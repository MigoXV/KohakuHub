"""长音频行投影、单元格提取和区间播放的回归。"""

import asyncio
import io
import json
import struct
import wave
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from subprocess import run
from types import SimpleNamespace

import pyarrow as pa
import pyarrow.parquet as pq
import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from kohakuhub.api.datasetviewer import audio as api
from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.datasetviewer import audio as media
from kohakuhub.datasetviewer.audio import byte_range, parquet_audio
from kohakuhub.datasetviewer.opus import open_opus_stream, opus_encoder
from kohakuhub.datasetviewer.repository import AudioCell, read_table


class Metered(io.BytesIO):
    bytes_read = 0

    def read(self, size=-1):
        value = super().read(size)
        self.bytes_read += len(value)
        return value


def waveform():
    target = io.BytesIO()
    with wave.open(target, "wb") as sound:
        sound.setparams((1, 2, 24_000, 0, "NONE", "not compressed"))
        sound.writeframes(struct.pack("<240h", *([5000] * 120 + [-5000] * 120)) * 1000)
    return target.getvalue()


@pytest.mark.asyncio
async def test_ffmpeg_yields_opus_audio_before_slow_input_finishes():
    if not (encoder := opus_encoder()):
        pytest.skip("FFmpeg with libopus is unavailable")
    wav = waveform()
    finished = asyncio.Event()
    allow_tail = asyncio.Event()

    async def source():
        yield wav[:131072]
        await allow_tail.wait()
        yield wav[131072:]
        finished.set()

    async with open_opus_stream(encoder, source(), "audio/wav") as stream:
        output = bytearray()
        while output.count(b"OggS") < 3:
            output.extend(await asyncio.wait_for(anext(stream), 5))
        assert output.startswith(b"OggS") and b"OpusHead" in output
        assert not finished.is_set()
        allow_tail.set()
        async for chunk in stream:
            output.extend(chunk)
        assert finished.is_set()
        assert len(output) < len(wav) // 3


@pytest.mark.asyncio
async def test_cancelling_opus_closes_the_input_stream():
    if not (encoder := opus_encoder()):
        pytest.skip("FFmpeg with libopus is unavailable")
    closed = asyncio.Event()

    async def source():
        try:
            yield waveform()[:131072]
            await asyncio.Event().wait()
        finally:
            closed.set()

    async with open_opus_stream(encoder, source(), "audio/wav") as stream:
        assert (await asyncio.wait_for(anext(stream), 5)).startswith(b"OggS")
        await stream.aclose()
    assert closed.is_set()


def test_progressive_audio_negotiates_opus_and_uses_complete_cache(monkeypatch, tmp_path):
    if not opus_encoder():
        pytest.skip("FFmpeg with libopus is unavailable")
    wav = waveform()
    objects = {}
    resolved = []
    reader_calls = []
    storage_ranges = []
    caller = None

    async def resolve(namespace, name, revision, user):
        resolved.append((namespace, name, revision, user))
        if user == "denied":
            raise HTTPException(404, "数据集不存在")
        return SimpleNamespace(id=10), None, "repo", "saved-revision"

    async def stored(_repo, _client, _storage, _commit, path):
        return "bucket", path, len(wav), None

    def read(*args, **kwargs):
        reader_calls.append(args)
        if args[0][1] == "links.parquet":
            return AudioCell("clip.wav", "audio/wav")
        if args[0][1] == "flac.parquet":
            return AudioCell("clip.flac", "audio/flac", flac)
        return AudioCell("clip.wav", "audio/wav", wav)

    def head(key):
        if key in objects:
            return {"ContentLength": len(objects[key]), "ContentType": "audio/ogg"}
        return None

    def stream(location, interval):
        storage_ranges.append((location[1], interval))
        content = objects.get(location[1], wav)
        if interval:
            content = content[interval[0] : interval[1] + 1]
        return io.BytesIO(), io.BytesIO(content)

    def store_opus(key, source):
        source.seek(0)
        objects[key] = source.read()

    @asynccontextmanager
    async def lock(*_args, **_kwargs):
        yield

    monkeypatch.setattr(api, "resolved_dataset", resolve)
    monkeypatch.setattr(api, "public_commit", lambda _repo, commit: commit)
    monkeypatch.setattr(api, "stored_file", stored)
    monkeypatch.setattr(api, "read_audio_cell", read)
    monkeypatch.setattr(api, "cached_audio", head)
    monkeypatch.setattr(api, "publication_guard", lock)
    monkeypatch.setattr(api, "open_audio_stream", stream)
    monkeypatch.setattr(api, "store_opus", store_opus)
    monkeypatch.setattr(api, "store_audio", lambda *_args: None)
    monkeypatch.setattr(api, "staged_cells", api.OrderedDict())
    flac_file = tmp_path / "clip.flac"
    run(
        [opus_encoder(), "-loglevel", "error", "-i", "pipe:0", str(flac_file)],
        input=wav, capture_output=True, check=True,
    )
    flac = flac_file.read_bytes()
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[get_optional_user] = lambda: caller

    base = "/dataset-viewer/alice/demo/audio"
    locator = {
        "revision": "main", "path": "data.parquet", "row": 3, "column": 1,
        "delivery": "progressive", "accept_opus": True,
    }
    with TestClient(app) as client:
        ready = client.post(base + "/prepare", json=locator).json()
        assert ready["status"] == "ready" and not reader_calls
        src = ready["src"].removeprefix(api.cfg.app.api_base)
        original = ready["fallback_src"].removeprefix(api.cfg.app.api_base)
        assert "revision=saved-revision" in src and "playback=opus" in src
        assert client.head(src).is_success and not reader_calls
        encoded = client.get(src, headers={"Range": "bytes=0-"})
        assert encoded.status_code == 200 and encoded.headers["content-type"] == "audio/ogg"
        assert "content-length" not in encoded.headers and b"OpusHead" in encoded.content
        assert len(reader_calls) == 1 and len(objects) == 1
        replay = client.get(src, headers={"Range": "bytes=0-3"})
        assert replay.status_code == 206 and replay.content == b"OggS"
        assert len(reader_calls) == 1
        raw = client.get(original, headers={"Range": "bytes=0-11"})
        assert raw.status_code == 206 and raw.content == wav[:12]
        assert raw.headers["content-type"] == "audio/wav"
        assert resolved[-1][2] == "saved-revision"

        caller = SimpleNamespace(dataset_audio_opus=False)
        off = client.post(base + "/prepare", json=locator).json()
        assert "playback=original" in off["src"] and "fallback_src" not in off
        assert client.get(src, headers={"Range": "bytes=0-3"}).content == b"RIFF"
        caller = None
        unsupported = client.post(base + "/prepare", json={**locator, "accept_opus": False}).json()
        assert "playback=original" in unsupported["src"]
        cached = client.post(base + "/prepare", json={**locator, "include_timing": True}).json()
        assert cached["duration_ms"] == 10_000 and cached["seek_mode"] == "native"

        fresh = {**locator, "path": "fresh.parquet", "include_timing": True}
        before = len(reader_calls)
        timed = client.post(base + "/prepare", json=fresh).json()
        assert timed["duration_ms"] == 10_000 and timed["seek_mode"] == "server"
        assert len(reader_calls) == before + 1
        timed_src = timed["src"].removeprefix(api.cfg.app.api_base)
        before_cache = set(objects)
        offset_ms = 7403
        shifted = client.get(f"{timed_src}&start_ms={offset_ms}")
        assert b"OpusHead" in shifted.content and shifted.is_success
        assert len(reader_calls) == before + 1 and set(objects) == before_cache
        assert client.get(f"{timed_src}&start_ms=10000").status_code == 416

        referenced = client.post(
            base + "/prepare", json={**fresh, "path": "links.parquet", "accept_opus": False}
        ).json()
        assert referenced["duration_ms"] == 10_000 and referenced["seek_mode"] == "server"
        storage_ranges.clear()
        original = referenced["src"].removeprefix(api.cfg.app.api_base)
        response = client.get(f"{original}&start_ms={offset_ms}", headers={"Range": "bytes=0-"})
        first_sample = 44 + offset_ms * 24 * 2
        assert response.status_code == 206
        with wave.open(io.BytesIO(response.content), "rb") as sound:
            assert sound.getnframes() == 240_000 - offset_ms * 24
            assert sound.readframes(20) == wav[first_sample:first_sample + 40]
        assert storage_ranges == [
            ("clip.wav", (0, 65_535)),
            ("clip.wav", (first_sample, len(wav) - 1)),
        ]

        lossless = client.post(base + "/prepare", json={**fresh, "path": "flac.parquet"}).json()
        assert lossless["duration_ms"] == 10_000 and lossless["seek_mode"] == "server"
        flac_src = lossless["src"].removeprefix(api.cfg.app.api_base)
        flac_slice = client.get(f"{flac_src}&start_ms=7000")
        assert flac_slice.is_success and b"OpusHead" in flac_slice.content
        samples = run(
            [opus_encoder(), "-loglevel", "error", "-i", "pipe:0", "-f", "s16le", "pipe:1"],
            input=flac_slice.content, capture_output=True, check=True,
        ).stdout
        assert len(samples) == 3 * 48_000 * 2

        direct = base + "?revision=saved-revision&path=clip.wav&playback=opus"
        file_audio = client.get(direct)
        assert file_audio.headers["content-type"] == "audio/ogg"
        assert b"OpusHead" in file_audio.content
        monkeypatch.setattr(api, "opus_encoder", lambda: None)
        raw = client.get(direct.replace("clip.wav", "fallback.wav"), headers={"Range": "bytes=0-11"})
        assert raw.status_code == 206 and raw.content == wav[:12]
        caller = "denied"
        assert client.get(src).status_code == 404
        assert client.get(f"{timed_src}&start_ms={offset_ms}").status_code == 404


def test_parquet_preview_skips_binary_and_preparation_reads_one_audio_group():
    media = pa.struct([("bytes", pa.binary()), ("path", pa.string())])
    schema = pa.schema([("clip", media), ("label", pa.int64())]).with_metadata(
        {
            "huggingface": json.dumps(
                {"info": {"features": {"clip": {"_type": "Audio"}}}}
            )
        }
    )
    first = b"fLaC" + b"x" * (9 * 1024**2)
    raw = io.BytesIO()
    pq.write_table(
        pa.Table.from_pylist(
            [
                {"clip": {"bytes": first, "path": None}, "label": 1},
                {"clip": {"bytes": None, "path": "long.flac"}, "label": 2},
                {"clip": None, "label": 3},
            ],
            schema=schema,
        ),
        raw,
        row_group_size=1,
        compression="NONE",
        use_dictionary=False,
    )
    source = Metered(raw.getvalue())
    rows = read_table(source, "parquet", limit=3, defer_audio=True).result()
    assert rows["rows"] == [
        [{"type": "audio", "path": "", "deferred": True}, 1],
        [{"type": "audio", "path": "long.flac", "deferred": True}, 2],
        [None, 3],
    ]
    assert source.bytes_read < 1024**2
    assert parquet_audio(source, 0, 0, inspect=True) is None
    assert parquet_audio(source, 0, 0, inspect=False).data == first
    assert parquet_audio(source, 1, 0, inspect=True).path == "long.flac"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (None, None),
        ("bytes=0-2", (0, 2)),
        ("bytes=7-", (7, 9)),
        ("bytes=-2", (8, 9)),
        ("bytes=8-30", (8, 9)),
    ],
)
def test_parse_single_audio_range(value, expected):
    assert byte_range(value, 10) == expected


@pytest.mark.parametrize(
    "value", ["bytes=10-", "bytes=8-2", "bytes=-0", "bytes=0-2,4-5"]
)
def test_bad_audio_range_returns_file_size(value):
    with pytest.raises(HTTPException) as error:
        byte_range(value, 10)
    assert error.value.status_code == 416
    assert error.value.headers["Content-Range"] == "bytes */10"


def test_media_routes_authorize_head_and_stream_only_requested_range(monkeypatch):
    requested = []
    bodies = []
    allow = True

    async def resolve(*_args):
        if not allow:
            raise HTTPException(404, "数据集不存在")
        return SimpleNamespace(id=10), None, "repo", "saved-revision"

    async def stored(*_args):
        return "bucket", "audio-object", 10, None

    def stream(location, interval):
        requested.append((location, interval))
        first, last = interval or (0, 9)
        body = io.BytesIO(b"0123456789"[first : last + 1])
        bodies.append(body)
        return io.BytesIO(), body

    monkeypatch.setattr(api, "resolved_dataset", resolve)
    monkeypatch.setattr(api, "stored_file", stored)
    monkeypatch.setattr(api, "open_audio_stream", stream)
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[get_optional_user] = lambda: None
    url = "/dataset-viewer/alice/demo/audio?revision=abc&path=example.flac"
    with TestClient(app) as client:
        head = client.head(url)
        assert head.status_code == 200 and head.headers["Content-Length"] == "10"
        assert head.content == b"" and not requested
        sliced = client.get(url, headers={"Range": "bytes=-3"})
        assert sliced.status_code == 206 and sliced.content == b"789"
        assert sliced.headers["Content-Range"] == "bytes 7-9/10"
        assert sliced.headers["Accept-Ranges"] == "bytes"
        assert sliced.headers["Cache-Control"] == "private, no-store"
        assert requested == [(("bucket", "audio-object", 10), (7, 9))]
        assert bodies[0].closed
        assert client.get(url, headers={"Range": "bytes=10-"}).status_code == 416
        allow = False
        assert client.get(url, headers={"Range": "bytes=0-1"}).status_code == 404
        assert len(requested) == 1


def test_audio_expiry_only_deletes_old_cache_objects(monkeypatch):
    now = datetime.now(timezone.utc)
    expired = f"{media.CACHE_PREFIX}10/old"
    deleted = []

    class Storage:
        def list_objects_v2(self, **params):
            assert params["Prefix"] == media.CACHE_PREFIX
            assert params["ContinuationToken"] == "previous"
            return {
                "Contents": [
                    {"Key": expired, "LastModified": now - timedelta(hours=25)},
                    {"Key": "lfs/old", "LastModified": now - timedelta(hours=25)},
                    {"Key": f"{media.CACHE_PREFIX}10/new", "LastModified": now},
                ],
                "NextContinuationToken": "next",
            }

        def delete_objects(self, **params):
            deleted.extend(obj["Key"] for obj in params["Delete"]["Objects"])
            return {}

        def close(self):
            pass

    monkeypatch.setattr(media, "get_s3_client", Storage)
    assert media.prune_audio_cache("previous") == "next"
    assert deleted == [expired]
