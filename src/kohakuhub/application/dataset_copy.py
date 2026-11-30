"""Copy an immutable dataset snapshot into an independently published repository."""

from contextlib import AsyncExitStack
from dataclasses import dataclass
from uuid import uuid4

import httpx
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException
from peewee import chunked

from kohakuhub.application.cleanup import wait_storage_deleted
from kohakuhub.application.commits import actor_metadata
from kohakuhub.application.discovery import queue_discovery
from kohakuhub.application.storage_accounting import check_quota, increment_storage
from kohakuhub.auth.permissions import (
    check_namespace_permission,
    check_repo_read_permission,
)
from kohakuhub.config import cfg
from kohakuhub.db import (
    CleanupTask,
    CommitIdentity,
    DatasetCopy,
    DatasetCopyLfs,
    File,
    FileSnapshot,
    LFSObjectHistory,
    Repository,
    RepositoryXetBlob,
    db,
)
from kohakuhub.db_operations import create_commit, get_organization, get_repository
from kohakuhub.domain.commits import git_blob_id
from kohakuhub.infrastructure import xet
from kohakuhub.infrastructure.write_guard import publication_guard
from kohakuhub.logger import get_logger
from kohakuhub.utils.lakefs import get_lakefs_client, lakefs_repo_name, resolve_revision
from kohakuhub.utils.names import normalize_name
from kohakuhub.utils.s3 import (
    delete_objects_with_prefix,
    get_lfs_key,
    get_object_metadata,
)

logger = get_logger("DATASET_COPY")
MESSAGE = "Duplicate dataset"


@dataclass
class CopyEntry:
    path: str
    size: int
    blob_id: str = ""
    sha256: str | None = None
    xet_hash: str | None = None
    xet_only: bool = False

    @property
    def etag(self):
        return self.sha256 or self.blob_id


async def inventory(client, source, storage_repo, commit):
    after = ""
    entries = []
    while True:
        page = await client.list_objects(
            repository=storage_repo, ref=commit, after=after
        )
        objects = (obj for obj in page["results"] if obj["path_type"] == "object")
        for obj in objects:
            path, size = obj["path"], obj["size_bytes"]
            checksum = obj.get("checksum", "")
            address = obj.get("physical_address", "")
            entry = CopyEntry(path, size)
            if checksum.startswith("sha256:") or "/lfs/" in address:
                entry.sha256 = (
                    checksum.removeprefix("sha256:")
                    if checksum.startswith("sha256:")
                    else address.rsplit("/", 1)[-1]
                )
                if not xet.valid_hash(entry.sha256):
                    raise xet.StorageUnavailable("Invalid stored LFS digest")
                pointer = f"version https://git-lfs.github.com/spec/v1\noid sha256:{entry.sha256}\nsize {size}\n"
                entry.blob_id = git_blob_id(pointer.encode())
                if "metadata" not in obj or obj["metadata"] is None:
                    obj = await client.stat_object(
                        repository=storage_repo, ref=commit, path=path
                    )
                entry.xet_only = xet.is_native_reference(obj)
            entries.append(entry)
        if not page.get("pagination", {}).get("has_more"):
            break
        after = page["pagination"]["next_offset"]

    hashes = xet.file_hashes(source, {item.sha256 for item in entries if item.sha256})
    for entry in entries:
        entry.xet_hash = hashes.get((entry.sha256, entry.size))
        if entry.xet_only and not entry.xet_hash:
            raise xet.StorageUnavailable("The source Xet reference is unavailable")
    return entries


def ensure_destination(namespace, name, storage_repo, *, pending=True):
    from kohakuhub.application.dataset_addresses import storage_name
    if storage_name(f"{namespace}/{name}"):
        raise HTTPException(409, "同名数据集已存在")
    conflicts = Repository.select(Repository.name).where(
        Repository.repo_type == "dataset", Repository.namespace == namespace
    )
    if any(normalize_name(repo.name) == normalize_name(name) for repo in conflicts):
        raise HTTPException(409, "同名数据集已存在")
    if (
        CleanupTask.select()
        .where(
            CleanupTask.storage_repo == storage_repo,
            CleanupTask.state.not_in(["completed", "cancelled"]),
        )
        .exists()
    ) or (
        pending and DatasetCopy.get_or_none(DatasetCopy.storage_repo == storage_repo)
    ):
        raise HTTPException(503, "目标数据集正在创建或清理，请稍后重试")


def enforce_quota(owner, size, private):
    allowed, error = check_quota(owner.username, size, private, owner.is_org)
    if not allowed:
        raise HTTPException(400, error)


async def stage_entries(client, copy, source_storage, commit, entries):
    target = copy.storage_repo
    verified = set()
    for entry in entries:
        if not entry.sha256:
            entry.blob_id = await client.copy_regular_object(
                source_storage, commit, target, entry.path, entry.size
            )
            continue
        key = get_lfs_key(entry.sha256)
        if not entry.xet_only and entry.sha256 not in verified:
            try:
                metadata = await get_object_metadata(cfg.s3.bucket, key)
            except (BotoCoreError, ClientError) as exc:
                raise xet.StorageUnavailable(
                    "Could not verify the source LFS file"
                ) from exc
            if metadata["size"] != entry.size:
                raise xet.StorageUnavailable("The stored LFS file size is incorrect")
            verified.add(entry.sha256)
        await client.link_physical_address(
            repository=target,
            branch="main",
            path=entry.path,
            staging_metadata={
                "staging": {"physical_address": f"s3://{cfg.s3.bucket}/{key}"},
                "checksum": f"sha256:{entry.sha256}",
                "size_bytes": entry.size,
                "user_metadata": {xet.XET_ONLY_METADATA: "1"} if entry.xet_only else {},
            },
        )


def publish(copy, owner, actor, name, private, size, entries, native, commit):
    namespace = owner.username
    with db.atomic():
        repo = Repository.create(
            repo_type="dataset",
            namespace=namespace,
            name=name,
            full_id=f"{namespace}/{name}",
            private=private,
            owner=owner,
            created_by=actor,
            used_bytes=size,
            xet_scope=copy.xet_scope,
        )
        create_commit(commit, repo, "dataset", "main", actor, actor.username, MESSAGE)
        for batch in chunked(entries, 100):
            File.insert_many(
                [
                    dict(
                        repository=repo,
                        path_in_repo=item.path,
                        size=item.size,
                        sha256=item.etag,
                        lfs=item.sha256 is not None,
                        owner=owner,
                    )
                    for item in batch
                ]
            ).execute()
            FileSnapshot.insert_many(
                [
                    dict(
                        repository=repo,
                        commit_id=commit,
                        path=item.path,
                        size=item.size,
                        etag=item.etag,
                        blob_id=item.blob_id,
                        lfs=item.sha256 is not None,
                    )
                    for item in batch
                ]
            ).execute()
            history = [
                dict(
                    repository=repo,
                    commit_id=commit,
                    path_in_repo=item.path,
                    sha256=item.sha256,
                    size=item.size,
                )
                for item in batch
                if item.sha256
            ]
            if history:
                LFSObjectHistory.insert_many(history).execute()
        for batch in chunked(native.values(), 100):
            RepositoryXetBlob.insert_many(
                [dict(repository=repo, **item) for item in batch]
            ).execute()
        increment_storage(namespace, size, private, owner.is_org)
        queue_discovery(repo, commit)
        copy.delete_instance()
        return repo


async def clean_copy(copy, client):
    """Only remove storage belonging to this reservation, even after an ambiguous create."""
    try:
        repo = await client.get_repository(copy.storage_repo)
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code != 404:
            raise
    else:
        owned = f"s3://{cfg.s3.bucket}/{copy.storage_prefix}"
        if repo["storage_namespace"].rstrip("/") == owned:
            await client.delete_repository(copy.storage_repo, force=True)
            if not await wait_storage_deleted(client, copy.storage_repo):
                raise RuntimeError("Dataset copy storage deletion is still pending")
    await delete_objects_with_prefix(cfg.s3.bucket, copy.storage_prefix + "/")
    if copy.xet_scope:
        await xet.drop_copy_references(copy.xet_scope)
    copy.delete_instance()


async def recover_dataset_copies():
    client = get_lakefs_client()
    for storage_repo in DatasetCopy.select(DatasetCopy.storage_repo).tuples():
        (key,) = storage_repo
        try:
            async with publication_guard(-1, key, timeout_seconds=0):
                if copy := DatasetCopy.get_or_none(DatasetCopy.storage_repo == key):
                    await clean_copy(copy, client)
        except TimeoutError:
            continue
        except Exception:
            logger.exception(f"Dataset copy cleanup failed for {key}")


async def duplicate_dataset(actor, source, namespace, name, private, revision):
    source_storage = lakefs_repo_name("dataset", source.full_id)
    target_id = f"{namespace}/{name}"
    target_storage = lakefs_repo_name("dataset", target_id)
    client = get_lakefs_client()
    async with AsyncExitStack() as locks:
        for key in sorted({source_storage, target_storage}):
            await locks.enter_async_context(publication_guard(-1, key))
        current = get_repository("dataset", source.namespace, source.name)
        if not current or current.id != source.id:
            raise HTTPException(404, "源数据集不存在")
        check_repo_read_permission(current, actor)
        check_namespace_permission(namespace, actor)
        if lakefs_repo_name("dataset", target_id) != target_storage:
            raise HTTPException(409, "目标数据集存储发生变化，请重试")
        ensure_destination(namespace, name, target_storage)
        if await client.repository_exists(target_storage):
            raise HTTPException(409, "目标数据集已存在")
        owner = get_organization(namespace) or actor
        if private is None:
            private = current.private

        identity = CommitIdentity.get_or_none(
            CommitIdentity.repository == current, CommitIdentity.public_id == revision
        )
        try:
            commit, _ = await resolve_revision(
                client, source_storage, identity.storage_id if identity else revision
            )
        except ValueError as exc:
            raise HTTPException(404, "源数据集版本不存在") from exc
        entries = await inventory(client, current, source_storage, commit)
        lfs = {file.sha256: file.size for file in entries if file.sha256}
        native = {
            file.sha256: dict(
                sha256=file.sha256, xet_hash=file.xet_hash, size=file.size
            )
            for file in entries
            if file.xet_hash
        }
        size = sum(file.size for file in entries if not file.sha256) + sum(lfs.values())
        enforce_quota(owner, size, private)

        nonce = uuid4().hex
        with db.atomic():
            copy = DatasetCopy.create(
                storage_repo=target_storage,
                storage_prefix=f"{target_storage}/copy-{nonce}",
            )
            for batch in chunked(lfs, 200):
                DatasetCopyLfs.insert_many(
                    [dict(copy=copy, sha256=digest) for digest in batch]
                ).execute()
        try:
            await client.create_repository(
                name=target_storage,
                storage_namespace=f"s3://{cfg.s3.bucket}/{copy.storage_prefix}",
                default_branch="main",
            )
            if native:
                copy.xet_scope = f"repo-copy-{nonce}"
                copy.save(only=[DatasetCopy.xet_scope])
                await xet.copy_references(
                    xet.repo_scope(current), copy.xet_scope, native.values()
                )
            await stage_entries(client, copy, source_storage, commit, entries)
            head = await (
                client.commit(target_storage, "main", MESSAGE, actor_metadata(actor))
                if entries
                else client.get_branch(repository=target_storage, branch="main")
            )
            target_commit = head["id"] if entries else head["commit_id"]
            async with publication_guard(-2, namespace):
                refreshed_source = Repository.get_by_id(current.id)
                check_repo_read_permission(refreshed_source, actor)
                check_namespace_permission(namespace, actor)
                ensure_destination(namespace, name, target_storage, pending=False)
                enforce_quota(owner, size, private)
                return publish(
                    copy,
                    owner,
                    actor,
                    name,
                    private,
                    size,
                    entries,
                    native,
                    target_commit,
                )
        except BaseException:
            # The reservation survives cancellation and process loss. Reconciliation
            # acquires the same destination lock before cleaning it up.
            try:
                if DatasetCopy.get_or_none(DatasetCopy.storage_repo == target_storage):
                    await clean_copy(copy, client)
            except Exception:
                logger.exception(
                    f"Dataset copy cleanup will be retried for {target_storage}"
                )
            raise
