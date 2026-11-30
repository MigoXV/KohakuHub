"""同源音频准备和 Range 播放，使用数据集查看器的仓库权限。"""

import asyncio
from collections import OrderedDict
from contextlib import AsyncExitStack, aclosing
from tempfile import NamedTemporaryFile, SpooledTemporaryFile
from time import monotonic
from typing import Literal
from urllib.parse import quote, unquote, urlencode, urlsplit

import httpx
from anyio import CancelScope
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse, StreamingResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.concurrency import iterate_in_threadpool, run_in_threadpool

from kohakuhub.api.datasetviewer.repository import (
    no_store,
    resolved_dataset,
    stored_file,
)
from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.config import cfg
from kohakuhub.datasetviewer.audio import (
    AudioStream,
    CHUNK_SIZE,
    MAX_AUDIO_BYTES,
    audio_error,
    byte_range,
    cache_key,
    cached_audio,
    open_audio_stream,
    prune_audio_cache,
    read_audio_cell,
    store_audio,
    store_opus,
)
from kohakuhub.datasetviewer.audio_timing import HEADER_LIMIT, audio_timing
from kohakuhub.datasetviewer.opus import INPUT_FORMATS, open_opus_stream, opus_encoder
from kohakuhub.datasetviewer.rate_limit import get_rate_limiter
from kohakuhub.datasetviewer.repository import (
    AUDIO_TYPES,
    AudioCell,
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
staged_cells = OrderedDict()
STAGED_CELL_LIFETIME = 90
encoding_slots = asyncio.Semaphore(2)
extraction_slots = asyncio.Semaphore(2)
Playback = Literal["original", "opus"]


class AudioLocator(BaseModel):
    revision: str = Field(min_length=1, max_length=255)
    path: str = Field(min_length=1, max_length=2048)
    row: int = Field(ge=0, le=(1 << 53) - 1)
    column: int = Field(ge=0, lt=100)
    member: str | None = Field(default=None, min_length=1, max_length=2048)
    delivery: Literal["legacy", "progressive"] = "legacy"
    accept_opus: bool = False
    include_timing: bool = False


def pending():
    return JSONResponse(
        {"status": "preparing", "retry_after": 2},
        status_code=202,
        headers={"Retry-After": "2", "Cache-Control": "private, no-store"},
    )


def playback_url(
    namespace, name, revision, locator=None, reference=None, playback=None
):
    if reference and urlsplit(reference).scheme in {"https", "http"}:
        return {"status": "ready", "src": reference}
    endpoint = f"{cfg.app.api_base}/dataset-viewer/{quote(namespace, safe='')}/{quote(name, safe='')}/audio"
    params = {"revision": revision, "path": reference if reference else locator.path}
    if reference is None:
        params.update(row=locator.row, column=locator.column)
        if locator.member is not None:
            params["member"] = locator.member
    if playback:
        params["playback"] = playback
    result = {"status": "ready", "src": f"{endpoint}?{urlencode(params)}"}
    if playback == "opus":
        params["playback"] = "original"
        result["fallback_src"] = f"{endpoint}?{urlencode(params)}"
    return result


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
        if body.delivery == "legacy" and key in jobs:
            return pending()
        revision = public_commit(repo, commit)
        if body.delivery == "progressive":
            prefer_opus = body.accept_opus and (user is None or user.dataset_audio_opus)
            playback = "opus" if prefer_opus else "original"
            result = playback_url(namespace, name, revision, body, playback=playback)
            if body.include_timing:
                source = (repo, client, storage, commit)
                async with AsyncExitStack() as resources:
                    clip, location, external = await progressive_source(
                        source, resources, key, body.path, body.row, body.column, body.member,
                    )
                    if external:
                        return playback_url(namespace, name, revision, reference=external)
                    if clip.data is not None:
                        stage_audio_cell(key, clip)
                    timing = await read_timing(clip, location)
                if timing:
                    seek_mode = "native"
                    cached = playback == "opus" and await run_in_threadpool(
                        cached_audio, f"{key}.opus-v1"
                    )
                    if not (cached and cached.get("ContentLength")):
                        size = location[2] if location else len(clip.data)
                        if timing.pcm:
                            seek_mode = "server"
                        elif playback == "opus" and size <= MAX_AUDIO_BYTES:
                            seek_mode = "original" if location and clip.path else "server"
                    result.update(duration_ms=timing.duration_ms, seek_mode=seek_mode)
            return result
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


async def media_response(
    request, media_type, location=None, payload=None, background=None, *, wav_segment=None,
):
    if wav_segment:
        header, data_start, data_stop, padding = wav_segment
        size = len(header) + data_stop - data_start + padding
    else:
        size = location[2] if location else len(payload)
    headers = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Length": str(size),
    }
    if request.method == "HEAD":
        return Response(headers=headers, media_type=media_type)
    interval = byte_range(request.headers.get("range"), size)
    start, stop = (interval[0], interval[1] + 1) if interval else (0, size)
    status = 206 if interval else 200
    if interval:
        headers.update(
            {
                "Content-Range": f"bytes {start}-{stop - 1}/{size}",
                "Content-Length": str(stop - start),
            }
        )
    if wav_segment:
        return StreamingResponse(
            wav_chunks(wav_segment, location, payload, start, stop),
            media_type=media_type, headers=headers, status_code=status,
        )
    if payload is not None:
        chunks = (
            payload[offset : min(offset + CHUNK_SIZE, stop)]
            for offset in range(start, stop, CHUNK_SIZE)
        )
        return StreamingResponse(
            chunks, media_type=media_type, headers=headers,
            status_code=status, background=background,
        )
    native = location[3]
    if native:
        if interval and stop - start <= xet.VERIFIED_RANGE_MAX_BYTES:
            data = await native.verified_range(start, stop)
            if data is not None:
                return Response(data, media_type=media_type, headers=headers, status_code=status)
        return StreamingResponse(
            native.stream(start, stop), media_type=media_type, headers=headers, status_code=status,
        )
    s3, body = await run_in_threadpool(open_audio_stream, location[:3], interval)
    return AudioStream(s3, body, media_type=media_type, headers=headers, status_code=status)


async def source_chunks(location, payload, start=0, stop=None):
    size = location[2] if location else len(payload)
    stop = size if stop is None else stop
    if payload is not None:
        for offset in range(start, stop, CHUNK_SIZE):
            yield payload[offset : min(offset + CHUNK_SIZE, stop)]
        return
    native = location[3]
    remaining = stop - start
    if native:
        stream = native.stream(start, stop)
        try:
            async for chunk in iterate_in_threadpool(stream):
                remaining -= len(chunk)
                yield chunk
        finally:
            with CancelScope(shield=True):
                await run_in_threadpool(stream.close)
    else:
        interval = (start, stop - 1) if start or stop != size else None
        s3, body = await run_in_threadpool(open_audio_stream, location[:3], interval)
        try:
            while chunk := await run_in_threadpool(body.read, CHUNK_SIZE):
                remaining -= len(chunk)
                yield chunk
        finally:
            with CancelScope(shield=True):
                try:
                    await run_in_threadpool(body.close)
                finally:
                    await run_in_threadpool(s3.close)
    if remaining:
        raise OSError("音频数据长度不完整")


async def read_timing(clip, location):
    if clip.media_type not in INPUT_FORMATS:
        return None
    size = location[2] if location else len(clip.data)
    if not size:
        return None
    # FLAC STREAMINFO is the first block. WAV can have chunks before the data header.
    stop = min(size, 42 if clip.media_type == "audio/flac" else HEADER_LIMIT)
    if clip.data is not None:
        header = clip.data[:stop]
    else:
        native = location[3]
        header = await native.verified_range(0, stop) if native else None
        if header is None:
            async with aclosing(source_chunks(location, None, stop=stop)) as stream:
                header = b"".join([chunk async for chunk in stream])
    return audio_timing(header, size, clip.media_type)


def stage_audio_cell(key, clip):
    previous = staged_cells.pop(key, None)
    if previous:
        previous[1].cancel()
    elif len(staged_cells) >= MAX_PREPARATIONS:
        _, (_, oldest_timer) = staged_cells.popitem(last=False)
        oldest_timer.cancel()
    expiry = asyncio.get_running_loop().call_later(
        STAGED_CELL_LIFETIME, staged_cells.pop, key, None
    )
    staged_cells[key] = clip, expiry


async def publish_original(repo_id, key, audio):
    try:
        async with publication_guard(repo_id, key, timeout_seconds=0.05):
            if not await run_in_threadpool(cached_audio, key):
                await run_in_threadpool(store_audio, key, audio)
    except TimeoutError:
        pass
    except Exception as exc:
        logger.warning(f"Dataset audio cache write failed: {type(exc).__name__}")


async def opus_response(resources, repo_id, key, media_type, chunks, *, start_ms=0):
    if encoding_slots.locked():
        return None
    try:
        async with AsyncExitStack() as encoding:
            await encoding.enter_async_context(encoding_slots)
            if key:
                await encoding.enter_async_context(
                    publication_guard(repo_id, key, timeout_seconds=0.05)
                )
            encoder = await run_in_threadpool(opus_encoder)
            if not encoder:
                return None
            if start_ms:
                # FFmpeg can seek within a file, while stdin only decodes sequentially.
                source = encoding.enter_context(NamedTemporaryFile(suffix=".flac"))
                async with aclosing(chunks):
                    async for chunk in chunks:
                        await run_in_threadpool(source.write, chunk)
                await run_in_threadpool(source.flush)
                context = open_opus_stream(
                    encoder, None, media_type, input_file=source.name, start_ms=start_ms
                )
            else:
                context = open_opus_stream(encoder, chunks, media_type)
            stream = await encoding.enter_async_context(context)
            encoding.push_async_callback(stream.aclose)
            first = await asyncio.wait_for(anext(stream), timeout=8)
            if not first.startswith(b"OggS"):
                raise OSError("FFmpeg returned an invalid Ogg stream")

            spool = (
                encoding.enter_context(SpooledTemporaryFile(max_size=1024 * 1024))
                if key else None
            )
            complete = False

            async def transfer():
                nonlocal complete
                if spool:
                    spool.write(first)
                yield first
                async for chunk in stream:
                    if spool:
                        if spool.tell() + len(chunk) > MAX_AUDIO_BYTES:
                            raise OSError("Opus output exceeds the audio preview limit")
                        spool.write(chunk)
                    yield chunk
                complete = True

            async def publish():
                if complete:
                    try:
                        await run_in_threadpool(store_opus, key, spool)
                    except Exception as exc:
                        logger.warning(f"Dataset Opus cache write failed: {type(exc).__name__}")

            resources.push_async_callback(encoding.pop_all().aclose)
            body = transfer()
            resources.push_async_callback(body.aclose)
            return StreamingResponse(
                body,
                media_type="audio/ogg",
                headers={
                    "Cache-Control": "private, no-store",
                    "X-Content-Type-Options": "nosniff",
                    "X-Accel-Buffering": "no",
                },
                background=BackgroundTask(publish) if spool else None,
            )
    except (TimeoutError, asyncio.TimeoutError):
        return None
    except (OSError, StopAsyncIteration) as exc:
        logger.warning(f"Dataset Opus startup failed: {type(exc).__name__}")
        return None


async def playback_resources():
    resources = AsyncExitStack()
    try:
        yield resources
    finally:
        with CancelScope(shield=True):
            await resources.aclose()


def pending_media_head(media_type=None):
    response = Response(
        media_type=media_type, headers={"Cache-Control": "private, no-store"}
    )
    del response.headers["content-length"]
    return response


async def progressive_source(source, resources, key, path, row, column, member, *, head=False):
    if (row is None) != (column is None) or (row is None and member is not None):
        raise HTTPException(422, "缺少音频行列位置")
    if row is None:
        clip = audio_cell(path)
        if not clip:
            raise HTTPException(415, "此文件格式不支持音频预览")
        return clip, await stored_file(*source, path), None

    kind = file_format(path)
    if not kind:
        raise HTTPException(415, "此文件格式不支持音频预览")
    if (kind == "tar") != (member is not None):
        raise HTTPException(422, "请从数据行或归档成员中选择音频")
    if staged := staged_cells.get(key):
        staged_cells.move_to_end(key)
        return staged[0], None, None
    cached = await run_in_threadpool(cached_audio, key)
    reference = None
    if cached:
        media_type = cached.get("ContentType")
        if media_type not in AUDIO_TYPES.values():
            raise HTTPException(415, "此文件格式不支持音频预览")
        if size := cached.get("ContentLength"):
            return AudioCell("", media_type), (cfg.s3.bucket, key, size, None), None
        if reference := cached.get("Metadata", {}).get("repo-path"):
            reference = unquote(reference)
    if not reference:
        if head:
            return None, None, None
        if extraction_slots.locked():
            raise HTTPException(429, "音频读取繁忙，请稍后重试")
        await resources.enter_async_context(extraction_slots)
        table = await stored_file(*source, path)
        clip = await run_in_threadpool(read_audio_cell, table, kind, row, column, member)
        if clip.data:
            if len(clip.data) > MAX_AUDIO_BYTES:
                raise HTTPException(413, "内嵌音频超过 256 MiB 的预览上限")
            return clip, None, None
        reference = await stored_audio_reference(*source, path, clip.path)
    if urlsplit(reference).scheme in {"https", "http"}:
        return None, None, reference
    return audio_cell(reference), await stored_file(*source, reference), None


async def wav_chunks(segment, location, payload, start=0, stop=None):
    header, data_start, data_stop, padding = segment
    header_size = len(header)
    data_end = header_size + data_stop - data_start
    stop = data_end + padding if stop is None else stop
    if start < header_size:
        yield header[start:min(stop, header_size)]
    low, high = max(start, header_size), min(stop, data_end)
    if low < high:
        async with aclosing(source_chunks(
            location, payload, data_start + low - header_size, data_start + high - header_size
        )) as data:
            async for chunk in data:
                yield chunk
    if stop > data_end:
        yield b"\x00"


async def progressive_audio(
    source, request, resources, path, row, column, member, playback, start_ms,
):
    repo, _, _, commit = source
    limiter = get_rate_limiter()
    limiter.check_rate_limit(request)
    resources.callback(limiter.finish_request, limiter.start_request(request))

    key = cache_key(repo.id, commit, path, row, column, member)
    opus_key = f"{key}.opus-v1"
    if playback == "opus" and not start_ms:
        cached = await run_in_threadpool(cached_audio, opus_key)
        if cached and (size := cached.get("ContentLength")):
            return await media_response(request, "audio/ogg", (cfg.s3.bucket, opus_key, size, None))

    head = request.method == "HEAD"
    clip, location, external = await progressive_source(
        source, resources, key, path, row, column, member, head=head
    )
    if external:
        if start_ms:
            raise HTTPException(416, "该音频使用浏览器定位")
        return RedirectResponse(external, headers={"Cache-Control": "private, no-store"})
    if clip is None:
        return pending_media_head()

    payload, media_type = clip.data, clip.media_type
    size = location[2] if location else len(payload)
    use_opus = playback == "opus" and media_type in INPUT_FORMATS and size <= MAX_AUDIO_BYTES
    if start_ms:
        timing = await read_timing(clip, location)
        if not timing or start_ms >= timing.duration_ms:
            raise HTTPException(416, "音频时间位置无效")
        if timing.pcm:
            segment = timing.pcm.segment(start_ms)
            if use_opus and not head:
                encoded = await opus_response(
                    resources, repo.id, None, media_type, wav_chunks(segment, location, payload)
                )
                if encoded is not None:
                    return encoded
            return await media_response(
                request, media_type, location, payload, wav_segment=segment
            )
        if use_opus and (payload is not None or not clip.path):
            if head:
                return pending_media_head("audio/ogg")
            encoded = await opus_response(
                resources, repo.id, None, media_type, source_chunks(location, payload),
                start_ms=start_ms,
            )
            if encoded is not None:
                return encoded
            raise HTTPException(503, "暂时无法转码此音频位置")
        raise HTTPException(416, "该音频使用浏览器定位")

    if use_opus:
        if head:
            return pending_media_head("audio/ogg")
        encoded = await opus_response(
            resources, repo.id, opus_key, media_type, source_chunks(location, payload)
        )
        if encoded is not None:
            return encoded
    background = BackgroundTask(publish_original, repo.id, key, clip) if payload else None
    return await media_response(request, media_type, location, payload, background)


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
    playback: Playback | None = None,
    start_ms: int = Query(default=0, ge=0, le=(1 << 53) - 1),
    user: User | None = Depends(get_optional_user),
    resources: AsyncExitStack = Depends(playback_resources),
):
    source = await resolved_dataset(namespace, name, revision, user)
    repo, _, _, commit = source
    try:
        if playback or start_ms:
            if user is not None and not user.dataset_audio_opus:
                playback = "original"
            return await progressive_audio(
                source, request, resources, path, row, column, member, playback or "original", start_ms
            )
        if row is None and column is None and member is None:
            audio = audio_cell(path)
            if not audio:
                raise HTTPException(415, "此文件格式不支持音频预览")
            location = await stored_file(*source, path)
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
        return await media_response(request, media_type, location)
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
    for _, timer in staged_cells.values():
        timer.cancel()
    staged_cells.clear()
