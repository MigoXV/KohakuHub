"""同源音频准备和 Range 播放，使用数据集查看器的仓库权限。"""

import asyncio
from collections import OrderedDict
from time import monotonic
from urllib.parse import quote, unquote, urlencode, urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from kohakuhub.api.datasetviewer.repository import (
    no_store,
    resolved_dataset,
    stored_file,
)
from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.config import cfg
from kohakuhub.datasetviewer.audio import (
    AudioStream,
    audio_error,
    byte_range,
    cache_key,
    cached_audio,
    open_audio_stream,
    prune_audio_cache,
    read_audio_cell,
    store_audio,
)
from kohakuhub.datasetviewer.rate_limit import get_rate_limiter
from kohakuhub.datasetviewer.repository import (
    AUDIO_TYPES,
    audio_cell,
    file_format,
    repository_audio_paths,
)
from kohakuhub.db import User
from kohakuhub.infrastructure import xet
from kohakuhub.infrastructure.versions import public_commit
from kohakuhub.infrastructure.write_guard import publication_guard
from kohakuhub.logger import get_logger

router = APIRouter(prefix="/dataset-viewer", tags=["Dataset Viewer"])
logger = get_logger("DATASET_AUDIO")
MAX_PREPARATIONS = 2
jobs = {}
failures = OrderedDict()


class AudioLocator(BaseModel):
    revision: str = Field(min_length=1, max_length=255)
    path: str = Field(min_length=1, max_length=2048)
    row: int = Field(ge=0, le=(1 << 53) - 1)
    column: int = Field(ge=0, lt=100)
    member: str | None = Field(default=None, min_length=1, max_length=2048)


def pending():
    return JSONResponse(
        {"status": "preparing", "retry_after": 2},
        status_code=202,
        headers={"Retry-After": "2", "Cache-Control": "private, no-store"},
    )


def playback_url(namespace, name, revision, locator=None, reference=None):
    if reference and urlsplit(reference).scheme in {"https", "http"}:
        return {"status": "ready", "src": reference}
    endpoint = f"{cfg.app.api_base}/dataset-viewer/{quote(namespace, safe='')}/{quote(name, safe='')}/audio"
    params = {"revision": revision, "path": reference if reference else locator.path}
    if reference is None:
        params.update(row=locator.row, column=locator.column)
        if locator.member is not None:
            params["member"] = locator.member
    return {"status": "ready", "src": f"{endpoint}?{urlencode(params)}"}


async def stored_audio_reference(repo, client, storage, commit, path, reference):
    url = urlsplit(reference)
    if (
        url.scheme in {"https", "http"}
        and url.hostname
        and url.username is None
        and url.password is None
    ):
        return reference
    for candidate in repository_audio_paths(path, reference):
        try:
            await stored_file(repo, client, storage, commit, candidate)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code != 404:
                raise
        else:
            return candidate
    raise HTTPException(404, "当前版本没有可播放的音频")


async def prepare_cached_audio(repo_id, key, location, kind, locator, audio, source):
    try:
        # 其他 worker 可同时收到轮询请求，只有持锁 worker 读取 Parquet 字节。
        async with publication_guard(repo_id, key, timeout_seconds=0.05):
            if await run_in_threadpool(cached_audio, key):
                return
            if audio is None:
                audio = await run_in_threadpool(
                    read_audio_cell,
                    location,
                    kind,
                    locator.row,
                    locator.column,
                    locator.member,
                )
            reference = None
            if not audio.data:
                reference = await stored_audio_reference(
                    *source, locator.path, audio.path
                )
            await run_in_threadpool(store_audio, key, audio, reference)
    except TimeoutError:
        # 共享缓存由另一 worker 准备，下一次轮询会检查成品。
        pass
    except Exception as exc:
        error = audio_error(exc)
        failures[key] = (monotonic() + 30, error.status_code, error.detail)
        if len(failures) > 128:
            failures.popitem(last=False)
        if error.status_code >= 500:
            logger.warning(f"Dataset audio preparation failed: {type(exc).__name__}")
    finally:
        jobs.pop(key, None)


@router.post("/{namespace}/{name}/audio/prepare", dependencies=[Depends(no_store)])
async def prepare_audio(
    namespace: str,
    name: str,
    body: AudioLocator,
    request: Request,
    user: User | None = Depends(get_optional_user),
):
    repo, client, storage, commit = await resolved_dataset(
        namespace, name, body.revision, user
    )
    kind = file_format(body.path)
    if kind is None:
        raise HTTPException(415, "此文件格式不支持音频预览")
    if (kind == "tar") != (body.member is not None):
        raise HTTPException(422, "请从数据行或归档成员中选择音频")
    limiter = get_rate_limiter()
    limiter.check_rate_limit(request)
    identifier = limiter.start_request(request)
    try:
        key = cache_key(repo.id, commit, body.path, body.row, body.column, body.member)
        if key in jobs:
            return pending()
        revision = public_commit(repo, commit)
        cached = await run_in_threadpool(cached_audio, key)
        if cached:
            reference = cached.get("Metadata", {}).get("repo-path")
            return playback_url(
                namespace,
                name,
                revision,
                body,
                reference=unquote(reference) if reference else None,
            )
        failed = failures.pop(key, None)
        if failed and monotonic() < failed[0]:
            raise HTTPException(failed[1], failed[2])

        location = await stored_file(repo, client, storage, commit, body.path)
        audio = await run_in_threadpool(
            read_audio_cell,
            location,
            kind,
            body.row,
            body.column,
            body.member,
            inspect=True,
        )
        source = (repo, client, storage, commit)
        if audio is not None and not audio.data:
            reference = await stored_audio_reference(*source, body.path, audio.path)
            return playback_url(namespace, name, revision, reference=reference)
        if key not in jobs:
            if len(jobs) >= MAX_PREPARATIONS:
                raise HTTPException(429, "音频准备繁忙，请稍后重试")
            jobs[key] = asyncio.create_task(
                prepare_cached_audio(repo.id, key, location, kind, body, audio, source),
                name="prepare-dataset-audio",
            )
        return pending()
    except HTTPException:
        raise
    except Exception as exc:
        raise audio_error(exc) from exc
    finally:
        limiter.finish_request(identifier)


@router.get("/{namespace}/{name}/audio", dependencies=[Depends(no_store)])
@router.head("/{namespace}/{name}/audio", dependencies=[Depends(no_store)])
async def stream_audio(
    namespace: str,
    name: str,
    request: Request,
    revision: str = Query(min_length=1, max_length=255),
    path: str = Query(min_length=1, max_length=2048),
    row: int | None = Query(default=None, ge=0, le=(1 << 53) - 1),
    column: int | None = Query(default=None, ge=0, lt=100),
    member: str | None = Query(default=None, min_length=1, max_length=2048),
    user: User | None = Depends(get_optional_user),
):
    repo, client, storage, commit = await resolved_dataset(
        namespace, name, revision, user
    )
    try:
        if row is None and column is None and member is None:
            audio = audio_cell(path)
            if not audio:
                raise HTTPException(415, "此文件格式不支持音频预览")
            location = await stored_file(repo, client, storage, commit, path)
            media_type = audio.media_type
        elif row is not None and column is not None:
            key = cache_key(repo.id, commit, path, row, column, member)
            cached = await run_in_threadpool(cached_audio, key)
            if not cached or not cached.get("ContentLength"):
                raise HTTPException(404, "音频播放资源尚未准备")
            location = cfg.s3.bucket, key, cached["ContentLength"], None
            media_type = cached.get("ContentType")
            if media_type not in AUDIO_TYPES.values():
                raise HTTPException(415, "此文件格式不支持音频预览")
        else:
            raise HTTPException(422, "缺少音频行列位置")

        size, native = location[2:]
        headers = {
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Length": str(size),
        }
        if request.method == "HEAD":
            return Response(headers=headers, media_type=media_type)
        interval = byte_range(request.headers.get("range"), size)
        if interval:
            start, end = interval
            headers.update(
                {
                    "Content-Range": f"bytes {start}-{end}/{size}",
                    "Content-Length": str(end - start + 1),
                }
            )
        if native:
            start, stop = (interval[0], interval[1] + 1) if interval else (0, size)
            if interval and stop - start <= xet.VERIFIED_RANGE_MAX_BYTES:
                data = await native.verified_range(start, stop)
                if data is not None:
                    return Response(
                        data, media_type=media_type, headers=headers, status_code=206
                    )
            return StreamingResponse(
                native.stream(start, stop),
                media_type=media_type,
                headers=headers,
                status_code=206 if interval else 200,
            )
        s3, body = await run_in_threadpool(open_audio_stream, location[:3], interval)
        return AudioStream(
            s3,
            body,
            media_type=media_type,
            headers=headers,
            status_code=206 if interval else 200,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise audio_error(exc) from exc


async def maintain_audio_cache():
    cursor = None
    while True:
        try:
            async with publication_guard(
                0, "dataset-viewer-audio-gc", timeout_seconds=0.05
            ):
                cursor = await run_in_threadpool(prune_audio_cache, cursor)
        except TimeoutError:
            pass
        except Exception as exc:
            cursor = None
            logger.warning(f"Dataset audio cache cleanup failed: {type(exc).__name__}")
        await asyncio.sleep(60 if cursor else 15 * 60)


async def stop_audio_preparations():
    active = tuple(jobs.values())
    for task in active:
        task.cancel()
    await asyncio.gather(*active, return_exceptions=True)
