"""Discovery queries, immutable indexing and bounded metadata reads."""

import asyncio
import io
import json
from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import pyarrow as pa
import pyarrow.parquet as parquet
import pytest

from kohakuhub.domain.discovery import (
    UnknownSize,
    card_facets,
    dataset_files,
    dataset_size,
    model_size,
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


def weights(name, dimensions):
    size = 4
    for dimension in dimensions:
        size *= dimension
    header = json.dumps(
        {name: {"dtype": "F32", "shape": dimensions, "data_offsets": [0, size]}}
    ).encode()
    return len(header).to_bytes(8, "little") + header + bytes(size)


@pytest.mark.asyncio
async def test_safetensors_counts_one_complete_weight_set_without_reading_tensors():
    files = {
        "part-1.safetensors": weights("first", [2, 3]),
        "part-2.safetensors": weights("second", [4]),
        "duplicate.safetensors": weights("first", [2, 3]),
    }
    files["model.safetensors.index.json"] = json.dumps(
        {"weight_map": {"first": "part-1.safetensors", "second": "part-2.safetensors"}}
    ).encode()
    requests = []
    sizes = {path: len(data) for path, data in files.items()}
    assert await model_size(sizes, content_reader(files, requests)) == 10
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

        def unavailable(*args):
            raise OSError("test outage")

        def available(bucket, key, size, start, length):
            events.append((key, start, length))
            return objects[key][start : start + length]

        monkeypatch.setattr(
            discovery,
            "get_lakefs_client",
            lambda: SimpleNamespace(
                get_branch=head, get_commit=commit, list_objects=ls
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
