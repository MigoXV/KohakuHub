"""Retryable directory projection from immutable main revisions."""

import asyncio
from contextlib import closing
from datetime import datetime, timedelta, timezone
from functools import partial
from uuid import uuid4

from peewee import JOIN

from kohakuhub.config import cfg
from kohakuhub.db import DiscoveryFacet, DiscoveryIndex, Repository, db
from kohakuhub.domain.discovery import (
    FILE_LIMIT,
    README_LIMIT,
    REPO_TYPES,
    TOTAL_LIMIT,
    UnknownSize,
    card_facets,
    dataset_files,
    dataset_size,
    model_size,
    parse_card,
)
from kohakuhub.infrastructure import xet
from kohakuhub.infrastructure.write_guard import publication_guard
from kohakuhub.logger import get_logger
from kohakuhub.utils.lakefs import get_lakefs_client, lakefs_repo_name
from kohakuhub.utils.s3 import get_s3_client, parse_s3_uri

logger = get_logger("DISCOVERY")
BATCH_SIZE = 12
MANIFEST_LIMIT = 10000


def with_discovery_index(query):
    return query.join(
        DiscoveryIndex,
        JOIN.LEFT_OUTER,
        on=(Repository.id == DiscoveryIndex.repository) & DiscoveryIndex.ready,
    )


def repository_cards(query):
    """Serialize repository cards from an already authorized query."""
    repos = list(
        query.select(
            Repository.id,
            Repository.full_id,
            Repository.private,
            Repository.created_at,
            Repository.downloads,
            Repository.likes_count,
            DiscoveryIndex.modified_at.alias("modified_at"),
            DiscoveryIndex.size.alias("size"),
            DiscoveryIndex.dataset_config.alias("dataset_config"),
        ).dicts()
    )
    by_repo = {}
    if repos:
        for facet in (
            DiscoveryFacet.select()
            .join(DiscoveryIndex)
            .where(
                DiscoveryFacet.repository.in_([repo["id"] for repo in repos])
                & DiscoveryIndex.ready
            )
            .order_by(DiscoveryFacet.value)
        ):
            by_repo.setdefault(facet.repository_id, {}).setdefault(
                facet.dimension, []
            ).append(facet.value)
    return {
        repo["id"]: {
            "id": repo["full_id"],
            "private": repo["private"],
            "updated_at": repo["modified_at"] or repo["created_at"],
            "downloads": repo["downloads"],
            "likes": repo["likes_count"],
            "size": repo["size"],
            "dataset_config": repo["dataset_config"],
            "metadata": by_repo.get(repo["id"], {}),
        }
        for repo in repos
    }


def now():
    return datetime.now(timezone.utc)


def queue_discovery(repo, revision=None):
    if repo.repo_type not in REPO_TYPES:
        return
    fields = dict(
        generation=uuid4().hex,
        revision=revision,
        ready=False,
        retry_at=now(),
        failures=0,
        size=None,
        dataset_config=None,
    )
    predicate = (
        (DiscoveryIndex.revision.is_null() | (DiscoveryIndex.revision != revision))
        if revision
        else None
    )
    DiscoveryIndex.insert(repository=repo.id, **fields).on_conflict(
        conflict_target=[DiscoveryIndex.repository], update=fields, where=predicate
    ).execute()


def seed_missing(limit):
    present = DiscoveryIndex.select(DiscoveryIndex.repository)
    for repo in (
        Repository.select()
        .where(
            Repository.repo_type.in_(tuple(REPO_TYPES)) & ~(Repository.id.in_(present))
        )
        .order_by(Repository.id)
        .limit(limit)
    ):
        DiscoveryIndex.insert(
            repository=repo.id, generation=uuid4().hex, retry_at=now()
        ).on_conflict_ignore().execute()


def pending_count():
    missing = (
        Repository.select()
        .where(
            Repository.repo_type.in_(tuple(REPO_TYPES))
            & ~(Repository.id.in_(DiscoveryIndex.select(DiscoveryIndex.repository)))
        )
        .count()
    )
    return (
        missing + DiscoveryIndex.select().where(DiscoveryIndex.ready == False).count()
    )


def _read_s3_range(bucket, key, size, start, length):
    with closing(get_s3_client(connect_timeout=4, read_timeout=8, retries=1)) as s3:
        response = s3.get_object(
            Bucket=bucket, Key=key, Range=f"bytes={start}-{start + length - 1}"
        )
        with closing(response["Body"]) as body:
            expected = f"bytes {start}-{start + length - 1}/{size}"
            if (
                response.get("ContentRange") != expected
                or response.get("ContentLength") != length
            ):
                raise UnknownSize()
            data = body.read(length + 1)
    if len(data) != length:
        raise OSError("Incomplete bounded object read")
    return data


class RevisionReader:

    def __init__(self, objects, repo=None, resolve_object=None):
        self.objects = objects
        self.repo = repo
        self.resolve_object = resolve_object
        self.used = 0

    async def read(self, path, start, length):
        object_info = self.objects[path]
        size = object_info["size_bytes"]
        if (
            start < 0
            or not 0 < length <= FILE_LIMIT
            or start + length > size
            or self.used + length > TOTAL_LIMIT
        ):
            raise UnknownSize()
        bucket, key = parse_s3_uri(object_info["physical_address"])
        if bucket != cfg.s3.bucket or not key:
            raise UnknownSize()
        self.used += length
        if key.startswith("lfs/") and self.repo and xet.supports_repo(self.repo):
            if self.resolve_object and not object_info.get("metadata"):
                object_info = await self.resolve_object(path=path)
            if xet.is_native_reference(object_info):
                blob = xet.native_reference(self.repo, object_info)
                stream = partial(
                    xet.stream_content,
                    xet.repo_scope(self.repo),
                    blob.xet_hash,
                    blob.size,
                )
                return await asyncio.to_thread(xet.read_range, stream, start, length)
        return await asyncio.to_thread(_read_s3_range, bucket, key, size, start, length)


async def revision_objects(client, storage, revision):
    objects = {}
    after = ""
    while True:
        page = await client.list_objects(
            repository=storage, ref=revision, amount=500, after=after
        )
        for obj in page.get("results", []):
            if obj.get("path_type") == "object":
                objects[obj["path"]] = obj
        pagination = page.get("pagination", {})
        if not pagination.get("has_more"):
            return objects, True
        cursor = pagination.get("next_offset")
        if len(objects) >= MANIFEST_LIMIT or not cursor or cursor == after:
            return objects, False
        after = cursor


async def read_repository_card(reader, files):
    filename = next(
        (path for path in ("README.md", "readme.md") if files.get(path)), None
    )
    if filename is None:
        return {}
    try:
        return await asyncio.to_thread(
            parse_card,
            await reader.read(filename, 0, min(files[filename], README_LIMIT)),
        )
    except UnknownSize:
        return {}


async def inspect_revision(repo, client, storage, revision):
    objects, complete = await revision_objects(client, storage, revision)
    files = {path: obj["size_bytes"] for path, obj in objects.items()}
    reader = RevisionReader(
        objects, repo, partial(client.stat_object, repository=storage, ref=revision)
    )
    card = await read_repository_card(reader, files)
    count = config = None
    paths = files
    if complete:
        try:
            if repo.repo_type == "model":
                count = await model_size(files, reader.read)
            else:
                selected = dataset_files(card, files)
                paths = selected.paths
                count = await dataset_size(selected, files, reader.read)
                config = selected.config
        except UnknownSize:
            pass
    return card_facets(repo.repo_type, card, paths), count, config


def _publish(job, revision, modified_at, facets, count, config):
    with db.atomic():
        changed = (
            DiscoveryIndex.update(
                ready=True,
                revision=revision,
                modified_at=modified_at,
                size=count,
                dataset_config=config,
                failures=0,
            )
            .where(
                (DiscoveryIndex.repository == job.repository_id)
                & (DiscoveryIndex.generation == job.generation)
            )
            .execute()
        )
        if not changed:
            return
        DiscoveryFacet.delete().where(
            DiscoveryFacet.repository == job.repository_id
        ).execute()
        rows = [
            (job.repository_id, dim, value)
            for dim, options in facets.items()
            for value in sorted(options)
        ]
        for start in range(0, len(rows), 250):
            DiscoveryFacet.insert_many(
                rows[start : start + 250],
                fields=[
                    DiscoveryFacet.repository,
                    DiscoveryFacet.dimension,
                    DiscoveryFacet.value,
                ],
            ).execute()


async def _index(job):
    repo = Repository.get_or_none(Repository.id == job.repository_id)
    if repo is None:
        return
    storage = lakefs_repo_name(repo.repo_type, repo.full_id)
    client = get_lakefs_client()
    head = await client.get_branch(repository=storage, branch="main")
    revision = head["commit_id"]
    updated = await client.get_commit(repository=storage, commit_id=revision)
    stamp = updated.get("creation_date")
    modified = datetime.fromtimestamp(stamp, timezone.utc) if stamp else None
    facets, count, config = await inspect_revision(repo, client, storage, revision)
    async with publication_guard(repo.id, "main", timeout_seconds=1):
        current = Repository.get_or_none(Repository.id == repo.id)
        if current is None or current.full_id != repo.full_id:
            return
        if (await client.get_branch(repository=storage, branch="main"))[
            "commit_id"
        ] != revision:
            return
        _publish(job, revision, modified, facets, count, config)


async def reindex_discovery(batch=BATCH_SIZE, *, retry_now=False):
    """Run one bounded batch. A competing web worker or CLI may own the batch."""
    try:
        async with publication_guard(0, "discovery-index", timeout_seconds=0.05):
            seed_missing(batch)
            query = DiscoveryIndex.select().where(DiscoveryIndex.ready == False)
            if not retry_now:
                query = query.where(DiscoveryIndex.retry_at <= now())
            jobs = list(
                query.order_by(
                    DiscoveryIndex.retry_at, DiscoveryIndex.repository
                ).limit(batch)
            )
            for job in jobs:
                try:
                    await asyncio.wait_for(_index(job), timeout=25)
                except Exception as error:
                    failures = min(16, job.failures + 1)
                    DiscoveryIndex.update(
                        failures=failures,
                        retry_at=now()
                        + timedelta(seconds=min(900, 15 * (2**failures))),
                    ).where(
                        (DiscoveryIndex.repository == job.repository_id)
                        & (DiscoveryIndex.generation == job.generation)
                    ).execute()
                    logger.warning(
                        f"Discovery index retry for repository {job.repository_id}: {type(error).__name__}"
                    )
            return len(jobs)
    except TimeoutError:
        return 0
