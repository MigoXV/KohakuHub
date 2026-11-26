"""数据集分页与只读查询的回归。"""

import asyncio
import io
import tarfile
import wave
from types import SimpleNamespace

import pyarrow as pa
import pyarrow.parquet as pq
import pytest
from PIL import Image

from kohakuhub.datasetviewer.repository import (
    archive_page,
    audio_cell,
    display_value,
    inline_image,
    preview_priority,
    query_sample,
    read_table,
    repository_audio_paths,
)
from kohakuhub.datasetviewer.selection import preview_subsets
from kohakuhub.infrastructure import xet


@pytest.mark.asyncio
@pytest.mark.parametrize("legacy_tail", [False, True])
async def test_preview_batches_large_xet_ranges(monkeypatch, legacy_tail):
    limit = xet.VERIFIED_RANGE_MAX_BYTES
    content = b"m" * (limit + 2) + b"tail"
    verified = []
    sdk_reads = []

    async def read_verified(resource, blob, start, end):
        assert resource == "authorized-repo" and blob.xet_hash == "test-hash"
        verified.append((start, end))
        if legacy_tail and start > 2:
            return None
        return content[start:end]

    def stream(resource, file_id, size, start, end):
        assert (resource, file_id, size) == ("authorized-repo", "test-hash", len(content))
        sdk_reads.append((start, end))
        yield content[start:end]

    monkeypatch.setattr(xet, "read_verified_range", read_verified)
    monkeypatch.setattr(xet, "stream_content", stream)
    native = xet.RepositoryFile(
        "authorized-repo", SimpleNamespace(xet_hash="test-hash", size=len(content))
    )
    assert await asyncio.to_thread(native.read, 2, len(content) - 2) == content[2:]
    assert verified == [(2, limit + 2), (limit + 2, len(content))]
    assert sdk_reads == ([(limit + 2, len(content))] if legacy_tail else [])


def test_preview_subsets_use_card_config_split_and_group_parquet_shards():
    files = [
        {"path": path, "format": "parquet"}
        for path in [
            "chunks/part-1.parquet",
            "chunks/part-0.parquet",
            "data/db-test-3h.parquet",
            "test/unrelated.parquet",
        ]
    ]
    card = {
        "configs": [
            {
                "config_name": "chunks",
                "data_dir": "chunks",
                "data_files": {"eval": "part-*.parquet"},
            },
            {
                "config_name": "default",
                "data_files": [
                    {"split": "full", "path": "data/db-test-3h.parquet"},
                    {"split": "bad", "path": "../test/*.parquet"},
                ],
            },
        ]
    }
    assert preview_subsets(card, files) == [
        {
            "name": "default",
            "splits": [{"name": "full", "files": ["data/db-test-3h.parquet"]}],
        },
        {
            "name": "chunks",
            "splits": [
                {
                    "name": "eval",
                    "files": ["chunks/part-0.parquet", "chunks/part-1.parquet"],
                }
            ],
        },
    ]
    assert preview_subsets({}, files) == []


def test_preview_infers_conventional_splits_without_inventing_config_names():
    files = [
        {"path": "data/test.parquet", "format": "parquet"},
        {"path": "data/train-00001-of-00002.parquet", "format": "parquet"},
        {"path": "train/part-0.parquet", "format": "parquet"},
    ]
    assert preview_subsets({}, files) == [
        {
            "name": "default",
            "splits": [
                {
                    "name": "train",
                    "files": ["data/train-00001-of-00002.parquet", "train/part-0.parquet"],
                },
                {"name": "test", "files": ["data/test.parquet"]},
            ],
        }
    ]


def test_table_result_returns_embedded_raster_images_with_a_size_budget():
    image = io.BytesIO()
    Image.new("L", (28, 28)).save(image, "PNG")
    payload = image.getvalue()
    parquet = io.BytesIO()
    pq.write_table(
        pa.table({"image": [{"bytes": payload, "path": None}], "label": [5]}), parquet
    )
    parquet.seek(0)
    result = read_table(parquet, "parquet").result()
    assert result["rows"][0][0].startswith("data:image/png;base64,iVBORw0KGgo")
    assert result["rows"][0][1] == 5
    assert inline_image(payload, len(payload) - 1) is None
    assert inline_image(b"arbitrary binary data", 1000) is None


def test_preview_prioritizes_training_tables_over_other_files_in_subdirectories():
    candidates = [
        ("data/test.parquet", "parquet"),
        ("z-split/train-00000-of-00001.parquet", "parquet"),
        ("data/test.tar", "tar"),
    ]
    assert (
        min(candidates, key=lambda item: preview_priority(*item))[0] == candidates[1][0]
    )


def test_csv_pages_count_records_instead_of_physical_lines():
    data = b'id,text\r\n1,"first\nsecond"\r\n2,third\r\n3,last\r\n'
    first = read_table(io.BytesIO(data), "csv", limit=1)
    second = read_table(io.BytesIO(data), "csv", offset=1, limit=2)
    assert first.rows == [["1", "first\nsecond"]]
    assert first.has_more
    assert second.rows == [["2", "third"], ["3", "last"]]
    assert not second.has_more


def test_parquet_page_crosses_row_groups_and_reports_total():
    stream = io.BytesIO()
    pq.write_table(pa.table({"id": list(range(8))}), stream, row_group_size=3)
    stream.seek(0)
    result = read_table(stream, "parquet", offset=2, limit=4)
    assert result.rows == [(2,), (3,), (4,), (5,)]
    assert result.total == 8 and result.has_more


def test_sql_aggregates_typed_sample_and_rejects_non_select():
    sample = read_table(io.BytesIO(b"id,n\n1,4\n2,7\n3,2\n"), "csv")
    assert query_sample(sample, "SELECT sum(n) FROM dataset", 50, "csv").rows == [(13,)]
    with pytest.raises(ValueError, match="只读 SELECT"):
        query_sample(sample, "CREATE TABLE output (n INT)", 50, "csv")


def test_tar_member_preview_uses_archive_path():
    stream = io.BytesIO()
    payload = b'{"text":"one"}\n{"text":"two"}\n'
    with tarfile.open(fileobj=stream, mode="w") as archive:
        member = tarfile.TarInfo("train/data.jsonl")
        member.size = len(payload)
        archive.addfile(member, io.BytesIO(payload))
    stream.seek(0)
    _, listing = archive_page(stream, 0, 50)
    assert listing.rows == [["train/data.jsonl", len(payload), "jsonl"]]
    stream.seek(0)
    format, page = archive_page(stream, 1, 50, "train/data.jsonl")
    assert format == "jsonl" and page.rows == [["two"]]


def test_parquet_audio_field_keeps_binary_out_of_row_response():
    wave_file = io.BytesIO()
    with wave.open(wave_file, "wb") as sound:
        sound.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
        sound.writeframes(b"\0\0" * 100)
    payload = wave_file.getvalue()
    raw = io.BytesIO()
    pq.write_table(pa.table({"audio": [{"bytes": payload, "path": None}]}), raw)
    raw.seek(0)
    result = read_table(raw, "parquet")
    assert result.result()["rows"] == [
        [{"type": "audio", "path": "", "embedded": True}]
    ]
    assert audio_cell(result.rows[0][0]).data == payload
    assert audio_cell(result.rows[0][0]).media_type == "audio/wav"
    assert display_value(b"not an audio file") == "二进制 · 17 字节"


def test_audio_path_resolves_against_snapshot_paths_without_external_fetches():
    assert repository_audio_paths("data/tables/train.jsonl", "../clips/a.wav") == (
        "data/clips/a.wav",
    )
    assert repository_audio_paths("data/train.jsonl", "clips/a.wav") == (
        "data/clips/a.wav",
        "clips/a.wav",
    )
    assert repository_audio_paths("data/train.jsonl", "/clips/a.wav") == (
        "clips/a.wav",
    )
    for path in ("https://example.com/a.wav", "//example.com/a.wav", "../../a.wav"):
        with pytest.raises(ValueError):
            repository_audio_paths("data/train.jsonl", path)
