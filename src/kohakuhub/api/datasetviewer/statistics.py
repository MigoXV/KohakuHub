"""Immutable split profiles, permission-checked even on cache hits."""

import csv
import io
from collections import OrderedDict, defaultdict
from contextlib import closing, contextmanager, nullcontext
from threading import Lock
from typing import Literal

import httpx
import pyarrow as pa
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from kohakuhub.api.datasetviewer.repository import (
    no_store,
    preview_slots,
    preview_sources,
    resolved_dataset,
    stored_file,
)
from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.datasetviewer.rate_limit import get_rate_limiter
from kohakuhub.datasetviewer.repository import (
    READ_BUDGET,
    ObjectReader,
    PreviewLimit,
    TablePage,
    file_format,
    read_table,
)
from kohakuhub.datasetviewer.statistics import (
    MAX_PROFILE_CELLS,
    MAX_PROFILE_ROWS,
    MAX_PROFILE_SHARDS,
    combine,
    profile_file,
)
from kohakuhub.infrastructure import xet
from kohakuhub.utils.s3 import get_s3_client

router = APIRouter(
    prefix="/dataset-viewer", tags=["Dataset Viewer"], dependencies=[Depends(no_store)]
)
cache = OrderedDict()
cache_lock = Lock()


class SplitRequest(BaseModel):
    revision: str = Field(default="main", min_length=1, max_length=255)
    subset: str | None = Field(None, max_length=128)
    split: str | None = Field(None, max_length=128)
    path: str | None = Field(None, max_length=2048)


class OrderRequest(SplitRequest):
    column: str = Field(min_length=1, max_length=160)
    direction: Literal["asc", "desc"]
    offset: int = Field(0, ge=0)
    limit: int = Field(50, ge=1, le=100)


@contextmanager
def source_at(location, kind, budget):
    bucket, key, size, native = location
    with nullcontext() if native else closing(get_s3_client()) as s3:
        reader = ObjectReader(
            s3,
            bucket,
            key,
            size,
            budget=budget,
            read_range=native.read if native else None,
        )
        with (
            reader
            if kind == "parquet"
            else io.BufferedReader(reader, buffer_size=64 * 1024)
        ) as source:
            yield source


def build_profile(locations, partial):
    parts = []
    n = len(locations)
    for path, loc in locations.items():
        kind = file_format(path)
        with source_at(loc, kind, READ_BUDGET // n) as source:
            try:
                parts.append(
                    (
                        path,
                        *profile_file(
                            source, kind, MAX_PROFILE_ROWS // n, MAX_PROFILE_CELLS // n
                        ),
                    )
                )
            except PreviewLimit:
                partial = True
    if not parts:
        raise PreviewLimit("当前文件超过列统计的读取预算")
    return combine(parts, partial)


async def get_profile(repo, client, storage, commit, body):
    key = (
        repo.id,
        storage,
        commit,
        body.subset,
        body.split,
        body.path if body.subset is None else None,
    )
    with cache_lock:
        if key in cache:
            cache.move_to_end(key)
            return cache[key]
    sources, subsets, complete = await preview_sources(repo, client, storage, commit)
    paths = []
    if body.subset is not None:
        for subset in subsets:
            if subset["name"] == body.subset:
                paths = next(
                    (s["files"] for s in subset["splits"] if s["name"] == body.split),
                    [],
                )
                break
    elif body.path and any(
        s["path"] == body.path and s["format"] != "tar" for s in sources
    ):
        paths = [body.path]
        complete = True
    if not paths:
        raise HTTPException(404, "当前版本没有此划分或表格文件")
    partial = not complete or len(paths) > MAX_PROFILE_SHARDS
    files = {
        p: await stored_file(repo, client, storage, commit, p)
        for p in paths[:MAX_PROFILE_SHARDS]
    }
    profile = await run_in_threadpool(build_profile, files, partial)
    with cache_lock:
        cache[key] = profile
        while len(cache) > 6:
            cache.popitem(last=False)
    return profile


def selected_rows(profile, locations, files):
    # Use the original projection for media cells. Read nearby requests together.
    by_file = defaultdict(list)
    for position, (path, index) in enumerate(locations):
        by_file[path].append((index, position))
    result = [None] * len(locations)
    refs = [None] * len(locations)
    for path, indices in by_file.items():
        kind = file_format(path)
        with source_at(files[path], kind, READ_BUDGET // len(by_file)) as source:
            indices.sort()
            while indices:
                start = indices[0][0]
                batch = (
                    [entry for entry in indices if entry[0] - start < 64]
                    if kind == "parquet"
                    else indices
                )
                indices = indices[len(batch) :]
                source.seek(0)
                page = read_table(
                    source, kind, start, batch[-1][0] - start + 1, defer_audio=True
                )
                mapping = {name: i for i, name in enumerate(page.columns)}
                for index, position in batch:
                    row = page.rows[index - start]
                    result[position] = [
                        row[mapping[k]] if k in mapping else None
                        for k in profile.columns
                    ]
                    refs[position] = {
                        "path": path,
                        "row": index,
                        "columns": [mapping.get(k) for k in profile.columns],
                    }
    return result, refs


async def evaluate(namespace, name, body, user, request, ordered):
    repo, client, storage, commit = await resolved_dataset(
        namespace, name, body.revision, user
    )
    limiter = get_rate_limiter()
    limiter.check_rate_limit(request)
    identifier = limiter.start_request(request)
    try:
        if not preview_slots.acquire(blocking=False):
            raise HTTPException(429, "查看器繁忙，请稍后重试")
        try:
            profile = await get_profile(repo, client, storage, commit, body)
            if not ordered:
                return profile.public()
            refs = profile.ordered(
                body.column, body.direction == "desc", body.offset, body.limit
            )
            files = {
                path: await stored_file(repo, client, storage, commit, path)
                for path in dict(refs)
            }
            rows, refs = await run_in_threadpool(selected_rows, profile, refs, files)
            total = len(profile.locations)
            page = TablePage(
                profile.columns, rows, body.offset + len(rows) < total, total
            )
            return {**page.result(), "locations": refs}
        finally:
            preview_slots.release()
    except PreviewLimit as exc:
        raise HTTPException(413, str(exc)) from exc
    except (pa.ArrowException, csv.Error, ValueError, RecursionError) as exc:
        raise HTTPException(422, str(exc) or "无法读取统计数据") from exc
    except (
        httpx.HTTPError,
        BotoCoreError,
        ClientError,
        xet.StorageUnavailable,
        OSError,
    ) as exc:
        raise HTTPException(503, "无法从当前版本读取统计数据") from exc
    finally:
        limiter.finish_request(identifier)


@router.post("/{namespace}/{name}/statistics")
async def statistics(
    namespace: str,
    name: str,
    body: SplitRequest,
    request: Request,
    user=Depends(get_optional_user),
):
    return await evaluate(namespace, name, body, user, request, False)


@router.post("/{namespace}/{name}/sorted-rows")
async def sorted_rows(
    namespace: str,
    name: str,
    body: OrderRequest,
    request: Request,
    user=Depends(get_optional_user),
):
    return await evaluate(namespace, name, body, user, request, True)
