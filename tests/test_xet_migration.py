import asyncio
import hashlib
from datetime import datetime, timedelta, timezone
from io import BytesIO
from uuid import uuid4

from botocore.exceptions import ClientError

from kohakuhub.application import xet_migration
from kohakuhub.config import cfg
from kohakuhub.db import (
    File,
    LFSObjectHistory,
    Repository,
    RepositoryXetBlob,
    User,
    XetMigrationFailure,
    db,
    init_db,
)


def test_backfill_lfs_history_and_current_files(monkeypatch):
    init_db()
    monkeypatch.setattr(cfg.xet, "endpoint", "http://xet.test")
    monkeypatch.setattr(cfg.xet, "signing_key", "test-migration-key")
    monkeypatch.setattr(cfg.xet, "auto_migrate_lfs", True)
    key = uuid4().hex
    owner = User.create(
        username=f"xet-{key}",
        normalized_name=f"xet-{key}",
        email=f"{key}@test.invalid",
        password_hash="test",
    )
    repos = {}
    for kind in ("model", "dataset", "space"):
        repos[kind] = Repository.create(
            repo_type=kind,
            namespace=owner.username,
            name="demo",
            full_id=f"{owner.username}/demo",
            owner=owner,
        )
    legacy = b"legacy object"
    oid = hashlib.sha256(legacy).hexdigest()
    missing, bad = "a" * 64, "b" * 64
    for kind, hashes in (("dataset", [missing, bad, oid, oid]), ("space", [oid])):
        for index, digest in enumerate(hashes):
            LFSObjectHistory.create(
                repository=repos[kind],
                path_in_repo=f"{index}.parquet",
                sha256=digest,
                size=len(legacy),
                commit_id=str(index),
            )
    for kind, path, lfs in (
        ("model", "weights.bin", True),
        ("dataset", "README.md", False),
    ):
        File.create(
            repository=repos[kind],
            path_in_repo=path,
            sha256=oid,
            size=len(legacy),
            lfs=lfs,
            owner=owner,
        )

    native = {}
    reads = []
    fail_once = {xet_migration.xet.repo_scope(repos["model"])}

    class ObjectStore:
        def close(self):
            pass

        def get_object(self, *, Bucket, Key):
            reads.append(Key)
            if Key.endswith(missing):
                raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
            content = legacy if Key.endswith(oid) else b"x" * len(legacy)
            body = BytesIO(content)
            body.iter_chunks = lambda size: iter(lambda: body.read(size), b"")
            return {"ContentLength": len(content), "Body": body}

    def upload(resource, path, *, with_sha256, isolate_staging):
        assert with_sha256 and isolate_staging
        if resource in fail_once:
            fail_once.remove(resource)
            raise xet_migration.xet.StorageUnavailable()
        with open(path, "rb") as stream:
            assert stream.read() == legacy
        native[resource, oid] = ("f" * 64, len(legacy))
        return "f" * 64

    async def content_info(resource, digest, *, sha256):
        assert sha256
        return native.get((resource, digest))

    monkeypatch.setattr(xet_migration, "get_s3_client", ObjectStore)
    monkeypatch.setattr(xet_migration.xet, "upload_file", upload)
    monkeypatch.setattr(xet_migration.xet, "content_info", content_info)

    async def run():
        for _ in range(4):
            assert await xet_migration.migrate_next_lfs_object()
        status = xet_migration.migration_status()
        assert status["retry"] == 1
        assert status["blocked"] == 2
        assert {row["reason"] for row in status["issues"]} == {
            "source_missing",
            "checksum_mismatch",
            "xet_upload_failed",
        }
        assert not await xet_migration.migrate_next_lfs_object()
        XetMigrationFailure.update(
            retry_at=datetime.now(timezone.utc) - timedelta(seconds=1)
        ).where(XetMigrationFailure.repository == repos["model"]).execute()
        assert await xet_migration.migrate_next_lfs_object()
        assert not await xet_migration.migrate_next_lfs_object()

    try:
        asyncio.run(run())
        assert len(reads) == 5
        assert (
            RepositoryXetBlob.get(
                RepositoryXetBlob.repository == repos["dataset"]
            ).sha256
            == oid
        )
        assert xet_migration.migration_status()["completed"] == 2
    finally:
        with db.atomic():
            Repository.delete().where(Repository.owner == owner).execute()
            owner.delete_instance()


def test_weight_manifest_checks_contents_and_only_publishes_requested_models(
    monkeypatch,
):
    import pytest

    init_db()
    monkeypatch.setattr(cfg.xet, "endpoint", "http://xet.test")
    monkeypatch.setattr(cfg.xet, "signing_key", "test-migration-key")
    key = uuid4().hex
    owner = User.create(
        username=key,
        normalized_name=key,
        email=f"{key}@test.invalid",
        password_hash="test",
    )
    content = b"sample weights"
    digest = hashlib.sha256(content).hexdigest()
    target = xet_migration.WeightTarget(
        repo=f"{key}/demo", path="model.safetensors", sha256=digest, size=len(content)
    )
    file_id = "f" * 64
    calls = []

    async def lookup(resource, sha, *, sha256):
        calls.append(resource)
        assert sha == digest and sha256
        return file_id, len(content)

    async def run(targets, apply):
        return [
            item async for item in xet_migration.migrate_weights(targets, apply=apply)
        ]

    monkeypatch.setattr(xet_migration.xet, "content_info", lookup)
    try:
        for kind in ("dataset", "model"):
            repo = Repository.create(
                repo_type=kind,
                namespace=key,
                name="demo",
                full_id=target.repo,
                owner=owner,
            )
            File.create(
                repository=repo,
                owner=owner,
                path_in_repo=target.path,
                lfs=True,
                sha256=digest,
                size=len(content),
            )
            XetMigrationFailure.create(
                repository=repo, sha256=digest, attempts=4, reason="retry"
            )
        assert asyncio.run(run([target], False))[0]["status"] == "ready"
        with pytest.raises(xet_migration.InvalidLfsObject):
            asyncio.run(run([target, target.model_copy(update={"size": 7})], True))
        assert not calls
        monkeypatch.setattr(
            xet_migration.xet, "stream_content", lambda *args: [b"x" * len(content)]
        )
        result = asyncio.run(run([target], True))[0]
        assert result["reason"] == "xet_download_mismatch"
        assert (
            not RepositoryXetBlob.select()
            .where(RepositoryXetBlob.sha256 == digest)
            .exists()
        )
        monkeypatch.setattr(
            xet_migration.xet,
            "stream_content",
            lambda *args: [content[:3], content[3:]],
        )
        for _ in range(2):
            assert asyncio.run(run([target], True))[0]["status"] == "verified"
        assert set(calls) == {xet_migration.xet.repo_scope(repo)}
        assert (
            RepositoryXetBlob.select().where(RepositoryXetBlob.sha256 == digest).count()
            == 1
        )
        assert (
            XetMigrationFailure.get(
                XetMigrationFailure.sha256 == digest
            ).repository.repo_type
            == "dataset"
        )
    finally:
        with db.atomic():
            Repository.delete().where(Repository.owner == owner).execute()
            owner.delete_instance()
