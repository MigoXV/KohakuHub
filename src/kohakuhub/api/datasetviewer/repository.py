"""已授权数据集仓库的目录和行预览接口，沿用 Dataset Viewer 许可证。"""

import csv
import io
import tarfile
from contextlib import closing, nullcontext
from functools import partial
from threading import BoundedSemaphore

import duckdb
import httpx
import pyarrow as pa
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.auth.permissions import check_repo_read_permission
from kohakuhub.application.discovery import RevisionReader, read_repository_card
from kohakuhub.config import cfg
from kohakuhub.datasetviewer.rate_limit import get_rate_limiter
from kohakuhub.datasetviewer.selection import preview_subsets
from kohakuhub.datasetviewer.repository import (
    MAX_MEMBER_BYTES,
    SQL_SAMPLE_ROWS,
    AudioCell,
    ObjectReader,
    PreviewLimit,
    archive_page,
    audio_cell,
    file_format,
    preview_priority,
    query_sample,
    read_table,
    repository_audio_paths,
)
from kohakuhub.db import User
from kohakuhub.db_operations import get_repository
from kohakuhub.infrastructure import xet
from kohakuhub.infrastructure.versions import public_commit
from kohakuhub.utils.lakefs import get_lakefs_client, lakefs_repo_name, resolve_revision
from kohakuhub.utils.s3 import get_s3_client, parse_s3_uri

router = APIRouter(prefix="/dataset-viewer", tags=["Dataset Viewer"])
preview_slots = BoundedSemaphore(3)


class AudioSelection(BaseModel):
    row: int = Field(ge=0, lt=100)
    column: int = Field(ge=0, lt=100)


class RowRequest(BaseModel):
    revision: str = Field(default="main", min_length=1, max_length=255)
    path: str = Field(min_length=1, max_length=2048)
    member: str | None = Field(default=None, min_length=1, max_length=2048)
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=50, ge=1, le=100)
    query: str | None = Field(default=None, min_length=1, max_length=4096)
    audio: AudioSelection | None = None


def no_store(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


async def resolved_dataset(namespace, name, revision, user):
    repo = get_repository("dataset", namespace, name)
    if repo is None:
        raise HTTPException(404, "数据集不存在")
    check_repo_read_permission(repo, user)
    client = get_lakefs_client()
    storage = lakefs_repo_name("dataset", repo.full_id)
    try:
        commit, _ = await resolve_revision(client, storage, revision)
    except ValueError as exc:
        raise HTTPException(404, "版本不存在") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(503, "版本存储暂不可用") from exc
    return repo, client, storage, commit


@router.get("/health")
async def health():
    return {"status": "ok", "service": "dataset-viewer"}


@router.get("/rate-limit")
async def rate_limit(request: Request):
    limiter = get_rate_limiter()
    return limiter.get_stats(limiter._get_identifier(request))


def preview_entry(item):
    path = item["path"]
    directory = item.get("path_type") == "common_prefix"
    kind = None if directory else file_format(path)
    if directory or kind:
        return {
            "path": path.rstrip("/"),
            "directory": directory,
            "format": kind,
            "size": item.get("size_bytes"),
        }
    return None


async def preview_sources(repo, client, storage, commit):
    objects = {}
    cursor = ""
    for _ in range(8):
        page = await client.list_objects(
            repository=storage, ref=commit, amount=512, after=cursor
        )
        objects.update(
            (item["path"], item)
            for item in page.get("results", [])
            if item.get("path_type") == "object"
        )
        pagination = page.get("pagination", {})
        if not pagination.get("has_more"):
            break
        next_cursor = pagination.get("next_offset")
        if not next_cursor or next_cursor == cursor:
            break
        cursor = next_cursor
    candidates = [entry for item in objects.values() if (entry := preview_entry(item))]
    candidates.sort(key=lambda item: preview_priority(item["path"], item["format"]))
    if candidates and candidates[0]["format"] != "tar":
        candidates = [item for item in candidates if item["format"] != "tar"]
    try:
        card = await read_repository_card(
            RevisionReader(
                objects,
                repo,
                partial(client.stat_object, repository=storage, ref=commit),
            ),
            {path: item["size_bytes"] for path, item in objects.items()},
        )
    except (BotoCoreError, ClientError, OSError, xet.StorageUnavailable):
        card = {}
    return candidates, preview_subsets(card, candidates), not pagination.get("has_more", False)


@router.get("/{namespace}/{name}/files", dependencies=[Depends(no_store)])
async def list_dataset_files(
    namespace: str,
    name: str,
    revision: str = Query("main", min_length=1, max_length=255),
    folder: str = Query("", max_length=2048),
    cursor: str = Query("", max_length=4096),
    auto_preview: bool = False,
    user: User | None = Depends(get_optional_user),
):
    repo, client, storage, commit = await resolved_dataset(
        namespace, name, revision, user
    )
    folder = folder.strip("/")
    suggested = None
    sources = []
    subsets = []
    try:
        if auto_preview and not folder and not cursor:
            sources, subsets, _ = await preview_sources(repo, client, storage, commit)
            if sources:
                suggested = sources[0]
                if subsets:
                    path = subsets[0]["splits"][0]["files"][0]
                    suggested = next(file for file in sources if file["path"] == path)
                folder = suggested["path"].rpartition("/")[0]
        page = await client.list_objects(
            repository=storage,
            ref=commit,
            prefix=f"{folder}/" if folder else "",
            delimiter="/",
            amount=100,
            after=cursor,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(503, "无法读取文件列表") from exc
    files = [
        entry for item in page.get("results", []) if (entry := preview_entry(item))
    ]
    pagination = page.get("pagination", {})
    return {
        "commit": public_commit(repo, commit),
        "files": files,
        "folder": folder,
        "suggested_file": suggested,
        "preview_files": sources,
        "preview_subsets": subsets,
        "next_cursor": (
            pagination.get("next_offset") if pagination.get("has_more") else None
        ),
    }


async def stored_file(repo, client, storage, commit, path):
    stat = await client.stat_object(repository=storage, ref=commit, path=path)
    bucket, key = parse_s3_uri(stat["physical_address"])
    if bucket != cfg.s3.bucket or not key:
        raise HTTPException(503, "该文件的存储位置不可用于预览")
    native = None
    if xet.is_native_reference(stat):
        blob = xet.native_reference(repo, stat)
        native = xet.RepositoryFile(xet.repo_scope(repo), blob)
    return bucket, key, stat["size_bytes"], native


def read_audio_file(bucket, key, size, native):
    if size > MAX_MEMBER_BYTES:
        raise PreviewLimit("音频预览上限为 8 MiB")
    if not preview_slots.acquire(blocking=False):
        raise HTTPException(429, "查看器繁忙，请稍后重试")
    try:
        if native:
            return native.read(0, size)
        with (
            closing(get_s3_client()) as s3,
            ObjectReader(s3, bucket, key, size) as source,
        ):
            return source.read(size)
    finally:
        preview_slots.release()


async def audio_response(audio, repo, client, storage, commit, table_path):
    data = audio.data
    if not data:
        for path in repository_audio_paths(table_path, audio.path):
            try:
                location = await stored_file(repo, client, storage, commit, path)
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code != 404:
                    raise
                continue
            data = await run_in_threadpool(read_audio_file, *location)
            break
    if not data:
        raise HTTPException(404, "当前版本没有可播放的音频")
    if len(data) > MAX_MEMBER_BYTES:
        raise PreviewLimit("音频预览上限为 8 MiB")
    return Response(
        data,
        media_type=audio.media_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


def load_rows(bucket, key, size, native, kind, request):
    if not preview_slots.acquire(blocking=False):
        raise HTTPException(429, "查看器繁忙，请稍后重试")
    try:
        read_range = native.read if native else None
        with nullcontext() if native else closing(get_s3_client()) as s3:
            reader = ObjectReader(s3, bucket, key, size, read_range=read_range)
            # Parquet 的短范围读取交给 Arrow，避免在稀疏列投影时预读音频列。
            with (
                reader
                if kind == "parquet"
                else io.BufferedReader(reader, buffer_size=256 * 1024)
            ) as source:
                if kind == "tar":
                    if request.query is not None:
                        raise ValueError("SQL 查询适用于独立的表格文件")
                    kind, page = archive_page(
                        source, request.offset, request.limit, request.member
                    )
                elif request.member is not None:
                    raise ValueError("只可从 TAR 归档选择条目")
                elif request.query is not None:
                    sample = read_table(
                        source, kind, limit=SQL_SAMPLE_ROWS, defer_audio=True
                    )
                    page = query_sample(sample, request.query, request.limit, kind)
                    return {
                        **page.result(),
                        "format": kind,
                        "sample_rows": len(sample.rows),
                        "sample_truncated": sample.has_more,
                    }
                else:
                    page = read_table(
                        source,
                        kind,
                        request.offset,
                        request.limit,
                        defer_audio=request.audio is None,
                    )
        if request.audio:
            try:
                value = page.rows[request.audio.row][request.audio.column]
            except IndexError as exc:
                raise HTTPException(404, "数据页中没有指定的音频字段") from exc
            audio = audio_cell(value)
            if audio is None:
                raise HTTPException(415, "此字段没有支持的音频")
            return audio
        return {**page.result(), "format": kind}
    finally:
        preview_slots.release()


@router.post("/{namespace}/{name}/rows", dependencies=[Depends(no_store)])
async def dataset_rows(
    namespace: str,
    name: str,
    body: RowRequest,
    request: Request,
    user: User | None = Depends(get_optional_user),
):
    # 任何存储位置都由已授权版本解析。浏览器不传 URL 或对象键。
    repo, client, storage, commit = await resolved_dataset(
        namespace, name, body.revision, user
    )
    kind = file_format(body.path)
    if kind is None:
        raise HTTPException(415, "此文件格式不支持表格预览")
    if body.audio and (body.query is not None or (kind == "tar" and not body.member)):
        raise HTTPException(422, "请从数据行或归档成员中选择音频")
    limiter = get_rate_limiter()
    limiter.check_rate_limit(request)
    identifier = limiter.start_request(request)
    try:
        location = await stored_file(repo, client, storage, commit, body.path)
        result = await run_in_threadpool(load_rows, *location, kind, body)
        if isinstance(result, AudioCell):
            return await audio_response(
                result, repo, client, storage, commit, body.path
            )
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "当前版本没有此文件") from exc
        raise HTTPException(503, "版本存储暂不可用") from exc
    except (
        BotoCoreError,
        ClientError,
        OSError,
        httpx.HTTPError,
        xet.StorageUnavailable,
    ) as exc:
        raise HTTPException(503, "无法从对象存储读取此文件") from exc
    except PreviewLimit as exc:
        raise HTTPException(413, str(exc)) from exc
    except duckdb.InterruptException as exc:
        raise HTTPException(408, "查询超过 5 秒，请简化 SQL") from exc
    except duckdb.Error as exc:
        raise HTTPException(
            400, "查询无法执行，请检查 SQL 和列名。表名为 dataset。"
        ) from exc
    except (
        pa.ArrowException,
        csv.Error,
        tarfile.TarError,
        UnicodeError,
        RecursionError,
    ) as exc:
        raise HTTPException(422, "无法解析文件，请检查格式与编码") from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    finally:
        limiter.finish_request(identifier)
    return {**result, "commit": public_commit(repo, commit), "size": location[2]}
