"""Backfill verified Xet mappings for published Git LFS objects."""

import asyncio
import hashlib
from contextlib import closing
from datetime import datetime, timedelta, timezone
from tempfile import NamedTemporaryFile

from botocore.exceptions import ClientError
from peewee import Case, JOIN, Select, fn
from pydantic import BaseModel, ConfigDict, Field

from kohakuhub.async_utils import run_in_s3_executor
from kohakuhub.config import cfg
from kohakuhub.db import (
    File,
    LFSObjectHistory,
    Repository,
    RepositoryXetBlob,
    XetMigrationFailure,
)
from kohakuhub.infrastructure import xet
from kohakuhub.infrastructure.versions import published_lfs_size
from kohakuhub.infrastructure.write_guard import publication_guard
from kohakuhub.logger import get_logger
from kohakuhub.utils.s3 import get_lfs_key, get_s3_client

logger = get_logger("XET_MIGRATION")
_REPO_TYPES = ("model", "dataset")
_CHUNK_SIZE = 1024 * 1024


class InvalidLfsObject(Exception):
    """An object could not be safely migrated without intervention."""


class WeightTarget(BaseModel):
    """Pin each requested model file to the exact published LFS object."""

    model_config = ConfigDict(strict=True, extra="forbid")
    repo: str = Field(min_length=1)
    path: str = Field(pattern=r"^.+\.safetensors$")
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    size: int = Field(gt=0)

    def repository_id(self):
        row = (
            File.select(File.repository)
            .join(Repository)
            .where(
                Repository.repo_type == "model",
                Repository.full_id == self.repo,
                File.path_in_repo == self.path,
                File.lfs,
                ~File.is_deleted,
                File.sha256 == self.sha256,
                File.size == self.size,
            )
            .scalar()
        )
        if row is None:
            raise InvalidLfsObject(f"target_changed: {self.repo}/{self.path}")
        return row


def _source(model, *columns):
    query = (
        model.select(*columns)
        .join(Repository)
        .where(Repository.repo_type.in_(_REPO_TYPES))
    )
    if model is File:
        query = query.where(File.lfs, ~File.is_deleted)
    return query


def _next_object():
    now = datetime.now(timezone.utc)
    for model in (LFSObjectHistory, File):
        done = RepositoryXetBlob.select(RepositoryXetBlob.id).where(
            RepositoryXetBlob.repository == model.repository,
            RepositoryXetBlob.sha256 == model.sha256,
        )
        deferred = XetMigrationFailure.select(XetMigrationFailure.id).where(
            XetMigrationFailure.repository == model.repository,
            XetMigrationFailure.sha256 == model.sha256,
            (
                XetMigrationFailure.retry_at.is_null()
                | (XetMigrationFailure.retry_at > now)
            ),
        )
        candidate = (
            _source(model, model.repository, model.sha256, model.size)
            .where(~fn.EXISTS(done), ~fn.EXISTS(deferred))
            .order_by(model.id)
            .tuples()
            .first()
        )
        if candidate:
            return candidate
    return None


def migration_status(limit=50):
    history = _source(
        LFSObjectHistory,
        LFSObjectHistory.repository.alias("repo"),
        LFSObjectHistory.sha256,
    )
    files = _source(File, File.repository.alias("repo"), File.sha256)
    objects = (history | files).alias("objects")
    state = Case(
        None,
        (
            (RepositoryXetBlob.id.is_null(False), "completed"),
            (XetMigrationFailure.id.is_null(), "pending"),
            (XetMigrationFailure.retry_at.is_null(), "blocked"),
        ),
        "retry",
    )
    summary = (
        Select(columns=[state, fn.COUNT(objects.c.sha256)])
        .from_(objects)
        .join(
            RepositoryXetBlob,
            JOIN.LEFT_OUTER,
            on=(
                (RepositoryXetBlob.repository == objects.c.repo)
                & (RepositoryXetBlob.sha256 == objects.c.sha256)
            ),
        )
        .join(
            XetMigrationFailure,
            JOIN.LEFT_OUTER,
            on=(
                (XetMigrationFailure.repository == objects.c.repo)
                & (XetMigrationFailure.sha256 == objects.c.sha256)
            ),
        )
        .group_by(state)
        .bind(Repository._meta.database)
    )
    counts = dict.fromkeys(("completed", "pending", "blocked", "retry"), 0)
    counts.update(summary.tuples())
    issues = (
        XetMigrationFailure.select(
            Repository.repo_type,
            Repository.full_id,
            XetMigrationFailure.sha256,
            XetMigrationFailure.reason,
            XetMigrationFailure.attempts,
            XetMigrationFailure.retry_at,
        )
        .join(Repository)
        .order_by(XetMigrationFailure.id)
        .limit(limit)
        .dicts()
    )
    return {**counts, "issues": list(issues)}


def _upload_existing_lfs(resource, sha256, size):
    digest = hashlib.sha256()
    try:
        with closing(get_s3_client()) as s3, NamedTemporaryFile() as local:
            source = s3.get_object(Bucket=cfg.s3.bucket, Key=get_lfs_key(sha256))
            with closing(source["Body"]) as body:
                if source["ContentLength"] != size:
                    raise InvalidLfsObject("size_mismatch")
                for chunk in body.iter_chunks(_CHUNK_SIZE):
                    local.write(chunk)
                    digest.update(chunk)
            if local.tell() != size or digest.hexdigest() != sha256:
                raise InvalidLfsObject("checksum_mismatch")
            local.flush()
            # A failed session can otherwise attach other repositories' staged
            # shards to a later migration, even when the new object is tiny.
            try:
                return xet.upload_file(
                    resource, local.name, with_sha256=True, isolate_staging=True
                )
            except RuntimeError as exc:
                raise xet.StorageUnavailable("xet_upload_failed") from exc
    except ClientError as exc:
        if exc.response["Error"]["Code"] in {"NoSuchKey", "NotFound", "404"}:
            raise InvalidLfsObject("source_missing") from exc
        raise


def _verify_download(resource, file_id, sha256, size):
    digest = hashlib.sha256()
    received = 0
    try:
        for chunk in xet.stream_content(resource, file_id, size):
            digest.update(chunk)
            received += len(chunk)
    except RuntimeError as exc:
        raise xet.StorageUnavailable("xet_download_failed") from exc
    if received != size or digest.hexdigest() != sha256:
        raise InvalidLfsObject("xet_download_mismatch")


async def _migrate_object(repo_id, sha256, size, *, target=None):
    repo = Repository.get_or_none(Repository.id == repo_id)
    if repo is None or published_lfs_size(repo, sha256, size) is None:
        if target:
            raise InvalidLfsObject("target_changed")
        return
    if not xet.valid_hash(sha256) or size < 0:
        raise InvalidLfsObject("invalid_metadata")
    resource = xet.repo_scope(repo)
    identity = await xet.content_info(resource, sha256, sha256=True)
    if identity is None:
        transfer = asyncio.create_task(
            run_in_s3_executor(_upload_existing_lfs, resource, sha256, size)
        )
        # Keep the worker lock until the in-flight transfer finishes on shutdown.
        try:
            uploaded = await asyncio.shield(transfer)
        except asyncio.CancelledError:
            await asyncio.gather(transfer, return_exceptions=True)
            raise
        identity = await xet.content_info(resource, sha256, sha256=True)
        if identity is None or identity[0] != uploaded:
            raise xet.StorageUnavailable("cas_unconfirmed")
    if identity[1] != size:
        raise InvalidLfsObject("cas_size_mismatch")
    if target:
        await run_in_s3_executor(_verify_download, resource, identity[0], sha256, size)
    with Repository._meta.database.atomic():
        if target and target.repository_id() != repo_id:
            raise InvalidLfsObject("target_changed")
        # A concurrent native upload may already have inserted the same mapping.
        RepositoryXetBlob.insert(
            repository=repo, sha256=sha256, xet_hash=identity[0], size=size
        ).on_conflict_ignore().execute()
        blob = xet.native_blob(repo, sha256, size)
        if blob is None or blob.xet_hash != identity[0]:
            raise InvalidLfsObject("mapping_conflict")
        XetMigrationFailure.delete().where(
            XetMigrationFailure.repository == repo,
            XetMigrationFailure.sha256 == sha256,
        ).execute()
    return identity[0]


def _failure_reason(exc):
    if isinstance(exc, InvalidLfsObject):
        return str(exc).split(":", 1)[0]
    if isinstance(exc, xet.StorageUnavailable) and str(exc) in {
        "xet_upload_failed",
        "xet_download_failed",
        "cas_unconfirmed",
    }:
        return str(exc)
    return type(exc).__name__


async def migrate_weights(targets, *, apply=False):
    """Preflight the entire manifest first. Never scan or drain the shared queue."""
    if not cfg.xet.enabled:
        raise ValueError("Xet is disabled")
    plan = [(target, target.repository_id()) for target in targets]
    for target, repo_id in plan:
        result = {"repo": target.repo, "path": target.path, "size": target.size}
        if not apply:
            yield {**result, "status": "ready"}
            continue
        async with publication_guard(0, "xet-lfs-migration", timeout_seconds=900):
            try:
                if target.repository_id() != repo_id:
                    raise InvalidLfsObject("target_changed")
                file_id = await _migrate_object(
                    repo_id, target.sha256, target.size, target=target
                )
            except Exception as exc:
                reason = _failure_reason(exc)
                logger.error(
                    f"Weight migration failed for repository {repo_id}: {reason}"
                )
                result.update(status="failed", reason=reason)
            else:
                result.update(status="verified", xetHash=file_id)
        yield result


def _record_failure(repo_id, sha256, reason, *, blocked=False):
    if not Repository.select().where(Repository.id == repo_id).exists():
        return
    failure = XetMigrationFailure.get_or_none(
        XetMigrationFailure.repository == repo_id,
        XetMigrationFailure.sha256 == sha256,
    )
    attempts = failure.attempts + 1 if failure else 1
    retry_at = (
        None
        if blocked
        else datetime.now(timezone.utc)
        + timedelta(seconds=min(3600, 15 * 2 ** min(attempts, 8)))
    )
    XetMigrationFailure.insert(
        repository=repo_id,
        sha256=sha256,
        attempts=attempts,
        retry_at=retry_at,
        reason=reason,
    ).on_conflict(
        conflict_target=[XetMigrationFailure.repository, XetMigrationFailure.sha256],
        preserve=[
            XetMigrationFailure.attempts,
            XetMigrationFailure.retry_at,
            XetMigrationFailure.reason,
        ],
    ).execute()
    logger.warning(
        f"LFS to Xet migration for repository {repo_id}, object {sha256[:12]}: {reason}"
    )


async def migrate_next_lfs_object():
    if not (cfg.xet.enabled and cfg.xet.auto_migrate_lfs):
        return False
    try:
        async with publication_guard(0, "xet-lfs-migration", timeout_seconds=0.05):
            candidate = _next_object()
            if candidate is None:
                return False
            repo_id, sha256, size = candidate
            try:
                await _migrate_object(repo_id, sha256, size)
            except InvalidLfsObject as exc:
                _record_failure(repo_id, sha256, str(exc), blocked=True)
            except Exception as exc:
                _record_failure(repo_id, sha256, _failure_reason(exc))
            return True
    except TimeoutError:
        return False


async def maintain_xet_migrations():
    while True:
        try:
            active = await migrate_next_lfs_object()
        except Exception as exc:
            logger.error(f"LFS to Xet migration scan failed: {type(exc).__name__}")
            active = False
        await asyncio.sleep(1 if active else 15)
