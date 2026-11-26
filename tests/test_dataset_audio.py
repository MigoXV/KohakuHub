"""长音频行投影、单元格提取和区间播放的回归。"""

import io
import json
from datetime import datetime, timedelta, timezone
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
from kohakuhub.datasetviewer.repository import read_table


class Metered(io.BytesIO):
    bytes_read = 0

    def read(self, size=-1):
        value = super().read(size)
        self.bytes_read += len(value)
        return value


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
