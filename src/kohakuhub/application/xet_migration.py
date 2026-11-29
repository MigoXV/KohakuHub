"""Backfill verified Xet mappings for published Git LFS objects."""

import asyncio
import hashlib
from contextlib import closing
from datetime import datetime, timedelta, timezone
from tempfile import NamedTemporaryFile

from botocore.exceptions import ClientError
from peewee import Case, JOIN, Select, fn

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
            return xet.upload_file(resource, local.name, with_sha256=True)
    except ClientError as exc:
        if exc.response["Error"]["Code"] in {"NoSuchKey", "NotFound", "404"}:
            raise InvalidLfsObject("source_missing") from exc
        raise


async def _migrate_object(repo_id, sha256, size):
    repo = Repository.get_or_none(Repository.id == repo_id)
    if repo is None or published_lfs_size(repo, sha256, size) is None:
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
            raise xet.StorageUnavailable(
                "CAS has not confirmed the uploaded LFS object"
            )
    if identity[1] != size:
        raise InvalidLfsObject("cas_size_mismatch")
    # A concurrent native upload may already have inserted the same mapping.
    RepositoryXetBlob.insert(
        repository=repo, sha256=sha256, xet_hash=identity[0], size=size
    ).on_conflict_ignore().execute()
    XetMigrationFailure.delete().where(
        XetMigrationFailure.repository == repo,
        XetMigrationFailure.sha256 == sha256,
    ).execute()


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
                _record_failure(repo_id, sha256, type(exc).__name__)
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
