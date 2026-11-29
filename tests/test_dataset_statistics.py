import io
import json
import wave
from types import SimpleNamespace

import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from kohakuhub.datasetviewer.statistics import column_summary, combine, profile_file


def parquet_bytes(table):
    output = io.BytesIO()
    pq.write_table(table, output)
    return output.getvalue()


def test_hf_types_audio_and_path_statistics():
    out = io.BytesIO()
    with wave.open(out, "wb") as audio:
        audio.setparams((1, 2, 8000, 0, "NONE", ""))
        audio.writeframes(bytes(8000))
    schema = pa.schema(
        [
            ("sound", pa.struct([("bytes", pa.binary()), ("path", pa.string())])),
            ("path", pa.string()),
            ("label", pa.int64()),
            ("topics", pa.string()),
        ],
        metadata={
            b"huggingface": json.dumps(
                {
                    "info": {
                        "features": {
                            "sound": {"_type": "Audio"},
                            "label": {
                                "_type": "ClassLabel",
                                "names": ["friends", "family"],
                            },
                        }
                    }
                }
            ).encode()
        },
    )
    data = pa.Table.from_pylist(
        [
            {
                "sound": {"bytes": out.getvalue(), "path": "a.wav"},
                "path": "audio/1385.wav",
                "label": i % 2,
                "topics": "汉" * (i + 1),
            }
            for i in range(16)
        ],
        schema=schema,
    )
    p = combine(
        [
            (
                "data.parquet",
                *profile_file(io.BytesIO(parquet_bytes(data)), "parquet", 100),
            )
        ]
    )
    assert not p.partial
    assert p.summaries["sound"]["kind"] == "duration"
    assert p.summaries["sound"]["min"] == 0.5
    assert p.summaries["path"]["type"] == "string"
    assert p.summaries["topics"]["min"] == 1 and p.summaries["topics"]["max"] == 16
    assert sum(p.summaries["topics"]["bins"]) == 16
    assert p.summaries["label"]["frequencies"] == [("friends", 8), ("family", 8)]
    assert column_summary("string", list("abcdefghij"), False)["kind"] == "classes"
    assert (
        column_summary("string", [str(i % 11) for i in range(55)], False)["kind"]
        == "classes"
    )
    assert (
        column_summary("string", [str(i % 11) for i in range(54)], False)["kind"]
        == "lengths"
    )


def test_split_order_is_stable_across_files_and_nulls_are_last():
    parts = [
        ("a.csv", *profile_file(io.BytesIO(b"id,value\nA,9\nB,3\nC,\n"), "csv", 100)),
        ("b.csv", *profile_file(io.BytesIO(b"id,value\nD,1\nE,3\n"), "csv", 100)),
    ]
    profile = combine(parts)
    assert profile.ordered("value", False, 0, 5) == [
        ("b.csv", 0),
        ("a.csv", 1),
        ("b.csv", 1),
        ("a.csv", 0),
        ("a.csv", 2),
    ]
    assert profile.ordered("value", True, 1, 3) == [
        ("a.csv", 1),
        ("b.csv", 1),
        ("b.csv", 0),
    ]
    partial = combine(parts, True)
    assert partial.public()["partial"] and not partial.summaries["value"]["sortable"]
    with pytest.raises(ValueError):
        partial.ordered("value", False, 0, 1)


def test_string_measurements_keep_storage_type_and_sort_numerically():
    audio = pa.struct([("bytes", pa.binary()), ("path", pa.string())])
    table = pa.table(
        {
            "tts_duration_seconds": ["12", "4.96", None],
            "tts_sample_rate": ["24000", "24000", "24000"],
            "tts_voice_id": ["001", "002", "001"],
            "tts_audio": pa.array([None] * 3, type=audio),
        }
    ).replace_schema_metadata(
        {b"huggingface": b'{"info":{"features":{"tts_audio":{"_type":"Audio"}}}}'}
    )
    path = "train.parquet"
    profile = combine(
        [(path, *profile_file(io.BytesIO(parquet_bytes(table)), "parquet", 100))]
    )
    durations = profile.summaries["tts_duration_seconds"]
    assert (durations["type"], durations["kind"], durations["min"]) == (
        "string",
        "numeric",
        4.96,
    )
    assert profile.ordered("tts_duration_seconds", False, 0, 3) == [
        (path, 1),
        (path, 0),
        (path, 2),
    ]
    assert profile.summaries["tts_sample_rate"]["kind"] == "numeric"
    assert profile.summaries["tts_voice_id"]["frequencies"] == [("001", 2), ("002", 1)]
    assert profile.summaries["tts_audio"]["min"] == 4.96


def test_statistics_and_sorted_endpoint_use_source_locators(client, monkeypatch):
    import kohakuhub.api.datasetviewer.statistics as api

    pieces = {
        "a.parquet": pa.table({"id": [1, 2], "value": [90, 20]}),
        "b.parquet": pa.table({"value": [5, 45], "id": [3, 4]}),
    }
    blobs = {p: parquet_bytes(t) for p, t in pieces.items()}

    async def resolve(*args):
        return SimpleNamespace(id=18), None, "store", "immutable-sha"

    async def sources(*args):
        return (
            [],
            [{"name": "audio", "splits": [{"name": "train", "files": list(blobs)}]}],
            True,
        )

    async def stored(repo, client, storage, commit, path):
        data = blobs[path]
        return (
            None,
            None,
            len(data),
            SimpleNamespace(read=lambda offset, size: data[offset : offset + size]),
        )

    monkeypatch.setattr(api, "resolved_dataset", resolve)
    monkeypatch.setattr(api, "preview_sources", sources)
    monkeypatch.setattr(api, "stored_file", stored)
    base = "/api/dataset-viewer/unit/ordered"
    body = {"subset": "audio", "split": "train"}
    stats = client.post(base + "/statistics", json=body)
    assert stats.status_code == 200, stats.text
    assert stats.json()["columns"]["value"]["min"] == 5
    res = client.post(
        base + "/sorted-rows",
        json={**body, "column": "value", "direction": "asc", "limit": 2},
    )
    assert res.status_code == 200, res.text
    result = res.json()
    assert result["rows"] == [[3, 5], [2, 20]]
    assert result["locations"] == [
        {"path": "b.parquet", "row": 0, "columns": [1, 0]},
        {"path": "a.parquet", "row": 1, "columns": [0, 1]},
    ]
    assert result["total_rows"] == 4 and result["has_more"]
