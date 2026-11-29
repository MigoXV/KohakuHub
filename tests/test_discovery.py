"""Discovery queries, immutable indexing and bounded metadata reads."""

import asyncio
import io
import json
import struct
from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import pyarrow as pa
import pyarrow.parquet as parquet
import pytest

from kohakuhub.domain.discovery import (
    UnknownSize,
    card_facets,
    dataset_data_bytes,
    dataset_files,
    dataset_size,
    model_size,
    model_weights_summary,
    parse_card,
)


def content_reader(files, requests):
    async def read(path, start, length):
        requests.append((path, start, length))
        data = files[path]
        if start < 0 or length <= 0 or start + length > len(data):
            raise UnknownSize()
        return data[start : start + length]

    return read


def weights(name, dimensions, dtype="F32"):
    size = {"F32": 4, "BF16": 2, "F8_E4M3": 1}[dtype]
    for dimension in dimensions:
        size *= dimension
    header = json.dumps(
        {name: {"dtype": dtype, "shape": dimensions, "data_offsets": [0, size]}}
    ).encode()
    return len(header).to_bytes(8, "little") + header + bytes(size)


def packed_fixture():
    spec = {
        "layer.weight_shape": ("I64", [2], struct.pack("<qq", 2, 9)),
        "other.weight_shape": ("I64", [2], struct.pack("<qq", 1, 8)),
        "layer.weight_packed": ("I32", [2, 2], bytes(16)),
        "other.weight_packed": ("I32", [1, 1], bytes(4)),
        "layer.weight_scale": ("BF16", [2, 1], bytes(4)),
        "layer.bias": ("BF16", [2], bytes(4)),
    }
    header = {"__metadata__": {"format": "pt"}}
    payload = bytearray()
    for name, (dtype, shape, data) in spec.items():
        start = len(payload)
        payload.extend(data)
        header[name] = {
            "dtype": dtype,
            "shape": shape,
            "data_offsets": [start, len(payload)],
        }
    raw = json.dumps(header).encode()
    index = {name: "model.safetensors" for name in spec}
    index["mtp.weight"] = "model_mtp.safetensors"
    return {
        "model.safetensors": len(raw).to_bytes(8, "little") + raw + bytes(payload),
        "model_mtp.safetensors": weights("mtp.weight", [2, 3], "BF16"),
        "model.safetensors.index.json": json.dumps({"weight_map": index}).encode(),
        "config.json": json.dumps(
            {
                "quantization_config": {
                    "quant_method": "compressed-tensors",
                    "format": "pack-quantized",
                    "config_groups": {
                        "group": {"weights": {"type": "int", "num_bits": 4}}
                    },
                },
            }
        ).encode(),
    }


@pytest.mark.asyncio
async def test_packed_weights_use_original_dimensions_and_one_batched_shape_read():
    files = packed_fixture()
    sizes = {path: len(data) for path, data in files.items()}
    reads = []
    assert await model_weights_summary(sizes, content_reader(files, reads)) == {
        "total": 34,
        "parameters": {"I32": 26, "BF16": 8},
    }
    assert await model_size(sizes, content_reader(files, [])) == 34
    path = "model.safetensors"
    data_start = 8 + int.from_bytes(files[path][:8], "little")
    assert [r for r in reads if r[0] == path and r[1] >= data_start] == [
        (path, data_start, 32),
    ]

    files[path] = (
        files[path][:data_start]
        + struct.pack("<qq", 2, 17)
        + files[path][data_start + 16 :]
    )
    with pytest.raises(UnknownSize):
        await model_weights_summary(sizes, content_reader(files, []))


def test_safetensors_preview_checks_permissions_and_keeps_raw_shapes(
    client, app, monkeypatch
):
    from kohakuhub.api.repo.routers import info
    from kohakuhub.application.repository_summary import RevisionReader
    from kohakuhub.auth.dependencies import get_optional_user

    owner = account("preview-" + uuid4().hex[:10])
    repo = repository(owner, "packed", private=True)
    files = packed_fixture()
    requests = []
    reads = []

    class Storage:
        async def stat_object(self, *, repository, ref, path):
            assert ref == "a" * 64
            requests.append(path)
            return {"size_bytes": len(files[path])}

    async def resolve(storage_client, storage, revision):
        assert revision == "release"
        return "a" * 64, None

    async def read(self, path, start, length):
        return await content_reader(files, reads)(path, start, length)

    monkeypatch.setattr(info, "get_lakefs_client", Storage)
    monkeypatch.setattr(info, "resolve_revision", resolve)
    monkeypatch.setattr(RevisionReader, "read", read)
    url = f"/api/models/{repo.full_id}/safetensors-preview"
    params = {"revision": "release", "path": "model.safetensors"}
    app.dependency_overrides[get_optional_user] = lambda: None
    try:
        assert client.get(url, params=params).status_code == 404
        assert requests == []
        app.dependency_overrides[get_optional_user] = lambda: owner
        response = client.get(url, params=params)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "private, no-store"
        body = response.json()
        assert body["revision"] == "a" * 40
        assert body["metadata"] == {"format": "pt"}
        assert body["logical_parameters"] == 28
        assert requests == ["model.safetensors", "config.json"]
        assert body["tensors"]["layer.weight_packed"] == {
            "dtype": "I32",
            "shape": [2, 2],
            "data_offsets": [32, 48],
            "logical_parameters": 18,
            "logical_shape": [2, 9],
        }
        assert body["tensors"]["layer.weight_scale"]["logical_parameters"] == 0

        files["config.json"] = b'{"quantization": {"bits": 8}}'
        body = client.get(url, params=params).json()
        assert body["logical_parameters"] is None
        assert body["tensors"]["layer.weight_packed"]["shape"] == [2, 2]
        assert "logical_parameters" not in body["tensors"]["layer.weight_packed"]
        assert (
            client.get(
                url, params={**params, "path": "../model.safetensors"}
            ).status_code
            == 422
        )
    finally:
        app.dependency_overrides.pop(get_optional_user, None)
        owner.delete_instance()


@pytest.mark.asyncio
async def test_safetensors_counts_one_complete_weight_set_without_reading_tensors():
    files = {
        "part-1.safetensors": weights("first", [2, 3]),
        "part-2.safetensors": weights("second", [4], "BF16"),
        "duplicate.safetensors": weights("first", [2, 3]),
    }
    files["model.safetensors.index.json"] = json.dumps(
        {"weight_map": {"first": "part-1.safetensors", "second": "part-2.safetensors"}}
    ).encode()
    requests = []
    sizes = {path: len(data) for path, data in files.items()}
    assert await model_weights_summary(sizes, content_reader(files, requests)) == {
        "total": 10,
        "parameters": {"F32": 6, "BF16": 4},
    }
    assert await model_size(sizes, content_reader(files, [])) == 10
    assert len(requests) == 5
    assert all(not path.startswith("duplicate") for path, _, _ in requests)
    assert all(
        start + length < sizes[path]
        for path, start, length in requests
        if path.endswith(".safetensors")
    )

    del sizes["part-2.safetensors"]
    with pytest.raises(UnknownSize):
        await model_size(sizes, content_reader(files, []))


@pytest.mark.asyncio
async def test_standalone_weights_summary_rejects_truncated_file():
    path = "model.safetensors"
    files = {path: weights("one", [3], "F8_E4M3")}
    sizes = {path: len(files[path])}
    assert await model_weights_summary(sizes, content_reader(files, [])) == {
        "total": 3,
        "parameters": {"F8_E4M3": 3},
    }
    sizes[path] -= 2
    with pytest.raises(UnknownSize):
        await model_weights_summary(sizes, content_reader(files, []))


@pytest.mark.asyncio
async def test_weights_summary_resolves_nested_shards_and_rejects_ambiguous_sets():
    index = "weights/encoder.safetensors.index.json"
    files = {
        index: json.dumps({"weight_map": {"one": "part.safetensors"}}).encode(),
        "weights/part.safetensors": weights("one", [5]),
        "other/standalone.safetensors": weights("one", [4]),
    }
    sizes = {path: len(data) for path, data in files.items()}
    assert await model_weights_summary(sizes, content_reader(files, [])) == {
        "total": 5,
        "parameters": {"F32": 5},
    }
    del sizes[index]
    with pytest.raises(UnknownSize):
        await model_weights_summary(sizes, content_reader(files, []))


def test_dataset_bytes_include_all_configs_and_deduplicate_paths():
    card = {
        "configs": [
            {"config_name": "default", "data_files": {"train": "data/train.parquet"}},
            {
                "config_name": "other",
                "data_files": ["data/*.parquet", "audio/test.wav"],
            },
        ]
    }
    files = {
        "data/train.parquet": 64,
        "data/test.parquet": 32,
        "audio/test.wav": 8,
        "README.md": 1000,
        "examples/screenshot.png": 1000,
    }
    assert dataset_data_bytes(card, files) == 104
    assert dataset_data_bytes({}, files) == 104
    del files["audio/test.wav"]
    with pytest.raises(UnknownSize):
        dataset_data_bytes(card, files)


@pytest.mark.asyncio
async def test_dataset_card_resolves_default_config_and_counts_structured_rows():
    sink = io.BytesIO()
    parquet.write_table(pa.table({"column": [1, 2, 3]}), sink, row_group_size=2)
    files = {
        "data/train.parquet": sink.getvalue(),
        "data/test.csv": b'col,number\n"first\nline",1\nsecond,2\n',
        "data/unselected.jsonl": b'{"sample":1}\n',
    }
    card = parse_card(b"""---
language: [en, zh]
license: apache-2.0
task_categories: [text-classification]
tags: [text, tabular, internal]
configs:
  - config_name: table
    default: true
    data_dir: data
    data_files:
      - split: train
        path: train*.parquet
      - split: test
        path: test.csv
  - config_name: other
    data_files: data/unselected.jsonl
---
Ignored markdown.
""")
    selection = dataset_files(card, files)
    assert selection.config == "table"
    assert card_facets("dataset", card, selection.paths) == {
        "language": {"en", "zh"},
        "license": {"apache-2.0"},
        "task": {"text-classification"},
        "modality": {"text", "tabular"},
        "format": {"csv", "parquet"},
    }
    requests = []
    sizes = {path: len(data) for path, data in files.items()}
    assert await dataset_size(selection, sizes, content_reader(files, requests)) == 5
    assert all(start > 0 for path, start, _ in requests if path.endswith(".parquet"))
    assert all("unselected" not in path for path, _, _ in requests)
    with pytest.raises(UnknownSize):
        dataset_files({}, files)
    assert parse_card(b"---\nlicense: [] ]\n---\n") == {}


def account(name):
    from kohakuhub.db import User

    return User.create(
        username=name,
        normalized_name=name,
        email=name + "@example.test",
        password_hash="unused",
    )


def repository(owner, name, private=False, kind="model"):
    from kohakuhub.db import Repository

    return Repository.create(
        owner=owner,
        namespace=owner.username,
        name=name,
        full_id=f"{owner.username}/{name}",
        repo_type=kind,
        private=private,
    )


def indexed(repo, size, **dimensions):
    from kohakuhub.db import DiscoveryFacet, DiscoveryIndex

    DiscoveryIndex.create(
        repository=repo,
        generation="version",
        revision="a",
        ready=True,
        retry_at=datetime.now(timezone.utc),
        size=size,
    )
    for dim, values in dimensions.items():
        for value in values:
            DiscoveryFacet.create(repository=repo.id, dimension=dim, value=value)


def test_revision_summary_resolves_snapshot_and_checks_private_read(
    client, app, monkeypatch
):
    from kohakuhub.api.repo.routers import info
    from kohakuhub.auth.dependencies import get_optional_user

    owner = account("summary-" + uuid4().hex[:10])
    repo = repository(owner, "samples", private=True, kind="dataset")
    calls = []

    class Storage:
        async def list_objects(self, *, repository, ref, amount, after):
            calls.append((repository, ref, after))
            if after:
                return {
                    "results": [
                        {
                            "path": "data/test.zip",
                            "path_type": "object",
                            "size_bytes": 64,
                        }
                    ]
                }
            return {
                "results": [
                    {"path": "data/train.zip", "path_type": "object", "size_bytes": 128}
                ],
                "pagination": {"has_more": True, "next_offset": "next"},
            }

        async def stat_object(self, **kwargs):
            pytest.fail("Dataset byte totals should only use the file listing")

    async def resolve(storage_client, storage, revision):
        assert revision == "release"
        return "a" * 64, None

    monkeypatch.setattr(info, "get_lakefs_client", Storage)
    monkeypatch.setattr(info, "resolve_revision", resolve)
    url = f"/api/datasets/{repo.full_id}/summary?revision=release"
    app.dependency_overrides[get_optional_user] = lambda: None
    try:
        assert client.get(url).status_code == 404
        assert calls == []
        app.dependency_overrides[get_optional_user] = lambda: owner
        response = client.get(url)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "private, no-store"
        assert response.json() == {
            "revision": "a" * 40,
            "dataset_size_bytes": 192,
            "default_row_count": None,
        }
        assert [(ref, after) for _, ref, after in calls] == [
            ("a" * 64, ""),
            ("a" * 64, "next"),
        ]
    finally:
        app.dependency_overrides.pop(get_optional_user, None)
        owner.delete_instance()


def test_discovery_applies_permissions_to_cards_ranges_and_disjunctive_facets(
    client, app, monkeypatch
):
    from kohakuhub.auth.dependencies import get_optional_user
    from kohakuhub.db import User
    from kohakuhub.utils import lakefs

    monkeypatch.setattr(
        lakefs,
        "get_lakefs_client",
        lambda: pytest.fail("directory read touched LakeFS"),
    )
    owner = account("discovery-" + uuid4().hex[:10])
    third_party = account("discovery-visitor-" + uuid4().hex[:8])
    base = "/api/discovery/models"
    app.dependency_overrides[get_optional_user] = lambda: None
    try:
        common = repository(owner, "common")
        indexed(common, 100, task=["text-generation"], language=["en"], license=["mit"])
        alternate = repository(owner, "alternate")
        indexed(
            alternate,
            200,
            task=["image-to-text"],
            language=["en"],
            license=["apache-2.0"],
        )
        secret = repository(owner, "secret", private=True)
        indexed(secret, 900, task=["private-only"], license=["private-license"])
        repository(owner, "unindexed")
        repository(owner, "dataset", kind="dataset")

        response = client.get(base, params={"search": owner.username})
        assert response.headers["cache-control"] == "private, no-store"
        public = response.json()
        assert public["total"] == 3
        assert public["size_range"] == {"min": 100, "max": 200}
        assert {item["size"] for item in public["items"]} == {100, 200, None}
        assert {opt["value"] for opt in public["facets"]["task"]} == {
            "text-generation",
            "image-to-text",
        }
        match = client.get(
            base,
            params=[
                ("search", owner.username),
                ("task", "text-generation"),
                ("task", "image-to-text"),
                ("language", "en"),
                ("min_size", "100"),
                ("max_size", "100"),
            ],
        ).json()
        assert [item["id"] for item in match["items"]] == [common.full_id]
        assert (
            client.get(base, params={"min_size": 101, "max_size": 100}).status_code
            == 422
        )

        app.dependency_overrides[get_optional_user] = lambda: third_party
        assert (
            client.get(
                base, params={"search": owner.username, "task": "private-only"}
            ).json()["total"]
            == 0
        )
        app.dependency_overrides[get_optional_user] = lambda: owner
        assert (
            client.get(
                base, params={"search": owner.username, "task": "private-only"}
            ).json()["total"]
            == 1
        )
        for number in range(24):
            repository(owner, f"extra-{number:02d}")
        first_page = client.get(
            base, params={"search": owner.username, "sort": "created"}
        ).json()
        next_page = client.get(
            base, params={"search": owner.username, "sort": "created", "page": 2}
        ).json()
        assert first_page["total"] == next_page["total"] == 28
        assert len(first_page["items"]) == 24 and len(next_page["items"]) == 4
        assert {repo["id"] for repo in first_page["items"]}.isdisjoint(
            repo["id"] for repo in next_page["items"]
        )
    finally:
        app.dependency_overrides.pop(get_optional_user, None)
        User.delete().where(User.id.in_([owner.id, third_party.id])).execute()


def test_stale_jobs_cannot_replace_facets_after_a_commit_or_move(client):
    from kohakuhub.application.discovery import _publish, queue_discovery
    from kohakuhub.db import DiscoveryFacet, DiscoveryIndex

    owner = account("discovery-version-" + uuid4().hex[:8])
    try:
        repo = repository(owner, "indexed")
        indexed(repo, 4, task=["old"])
        first = DiscoveryIndex.get_by_id(repo.id)
        queue_discovery(repo, "b")
        second = DiscoveryIndex.get_by_id(repo.id)
        assert not second.ready and second.size is None
        queue_discovery(repo, "b")
        assert DiscoveryIndex.get_by_id(repo.id).generation == second.generation
        _publish(first, "a", None, {"task": {"stale"}}, 4, None)
        assert not DiscoveryIndex.get_by_id(repo.id).ready
        _publish(second, "b", None, {"task": {"new"}}, 7, None)
        assert DiscoveryIndex.get_by_id(repo.id).size == 7
        assert [
            row.value
            for row in DiscoveryFacet.select().where(
                DiscoveryFacet.repository == repo.id
            )
        ] == ["new"]
        queue_discovery(repo)
        _publish(second, "b", None, {}, 999, None)
        assert not DiscoveryIndex.get_by_id(repo.id).ready
        repo.delete_instance()
        assert DiscoveryIndex.get_or_none(DiscoveryIndex.repository == repo.id) is None
        assert (
            not DiscoveryFacet.select()
            .where(DiscoveryFacet.repository == repo.id)
            .exists()
        )
    finally:
        owner.delete_instance()


@pytest.mark.asyncio
async def test_revision_inspection_and_storage_failure_retry(client, monkeypatch):
    from kohakuhub.application import discovery
    from kohakuhub.db import DiscoveryIndex

    owner = account("discovery-backfill-" + uuid4().hex[:8])
    try:
        repo = repository(owner, "indexed")
        objects = {
            "README.md": b"---\npipeline_tag: text-generation\n---\n",
            "model.safetensors": weights("weight", [3, 5]),
        }
        events = []

        async def head(**kwargs):
            return {"commit_id": "test-revision"}

        async def commit(**kwargs):
            return {"creation_date": 1720000000}

        async def ls(**kwargs):
            assert kwargs["ref"] == "test-revision"
            return {
                "results": [
                    {
                        "path_type": "object",
                        "path": path,
                        "size_bytes": len(data),
                        "physical_address": f"s3://{discovery.cfg.s3.bucket}/{path}",
                    }
                    for path, data in objects.items()
                ]
            }

        async def stat(**kwargs):
            pytest.fail("Regular S3 objects should use the manifest's address")

        def unavailable(*args):
            raise OSError("test outage")

        def available(bucket, key, size, start, length):
            events.append((key, start, length))
            return objects[key][start : start + length]

        monkeypatch.setattr(
            discovery,
            "get_lakefs_client",
            lambda: SimpleNamespace(
                get_branch=head, get_commit=commit, list_objects=ls, stat_object=stat
            ),
        )
        monkeypatch.setattr(discovery, "_read_s3_range", unavailable)
        discovery.queue_discovery(repo, "test-revision")
        await discovery.reindex_discovery(retry_now=True)
        failed = DiscoveryIndex.get_by_id(repo.id)
        assert failed.failures == 1 and not failed.ready
        monkeypatch.setattr(discovery, "_read_s3_range", available)
        await discovery.reindex_discovery(retry_now=True)
        indexed_row = DiscoveryIndex.get_by_id(repo.id)
        assert indexed_row.ready and indexed_row.size == 15
        assert all(
            start + length < len(objects[key])
            for key, start, length in events
            if key.endswith(".safetensors")
        )
    finally:
        owner.delete_instance()
