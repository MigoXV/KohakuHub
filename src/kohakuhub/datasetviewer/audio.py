"""按需准备音频，并通过有界的对象存储读取提供播放。"""

import csv
import hashlib
import io
import json
import re
import tarfile
from contextlib import closing, nullcontext
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx
import pyarrow as pa
import pyarrow.parquet as pq
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException
from starlette.responses import StreamingResponse

from kohakuhub.config import cfg
from kohakuhub.datasetviewer.repository import (
    ObjectReader,
    PreviewLimit,
    archive_page,
    audio_cell,
    audio_struct,
    read_table,
)
from kohakuhub.infrastructure import xet
from kohakuhub.utils.s3 import get_s3_client

CACHE_PREFIX = "_dataset_viewer/audio/v1/"
CACHE_TTL = timedelta(hours=24)
MAX_AUDIO_BYTES = 256 * 1024**2
MAX_AUDIO_COLUMN_BYTES = MAX_AUDIO_BYTES + 8 * 1024**2
CHUNK_SIZE = 256 * 1024
MISSING_OBJECT = {"404", "NoSuchKey", "NotFound"}


def cache_key(repo_id, commit, path, row, column, member):
    locator = json.dumps([commit, path, row, column, member], separators=(",", ":"))
    digest = hashlib.sha256(locator.encode()).hexdigest()
    return f"{CACHE_PREFIX}{repo_id}/{digest}"


def cached_audio(key):
    with closing(get_s3_client(connect_timeout=4, read_timeout=8, retries=1)) as s3:
        try:
            return s3.head_object(Bucket=cfg.s3.bucket, Key=key)
        except ClientError as exc:
            if exc.response["Error"]["Code"] not in MISSING_OBJECT:
                raise
    return None


def store_audio(key, audio, reference=None):
    payload = audio.data or b""
    if len(payload) > MAX_AUDIO_BYTES:
        raise PreviewLimit("内嵌音频超过 256 MiB 的播放准备上限。")
    with closing(get_s3_client()) as s3:
        s3.put_object(
            Bucket=cfg.s3.bucket,
            Key=key,
            Body=payload,
            ContentType=audio.media_type,
            Metadata={"repo-path": quote(reference, safe="")} if reference else {},
        )


def store_opus(key, source):
    source.seek(0)
    with closing(get_s3_client(connect_timeout=4, read_timeout=20, retries=1)) as s3:
        s3.put_object(
            Bucket=cfg.s3.bucket, Key=key, Body=source, ContentType="audio/ogg"
        )


def prune_audio_cache(cursor):
    cutoff = datetime.now(timezone.utc) - CACHE_TTL
    with closing(get_s3_client()) as s3:
        query = {"Bucket": cfg.s3.bucket, "Prefix": CACHE_PREFIX, "MaxKeys": 500}
        if cursor:
            query["ContinuationToken"] = cursor
        page = s3.list_objects_v2(**query)
        expired = [
            {"Key": item["Key"]}
            for item in page.get("Contents", [])
            if item["Key"].startswith(CACHE_PREFIX) and item["LastModified"] < cutoff
        ]
        if expired:
            result = s3.delete_objects(
                Bucket=cfg.s3.bucket, Delete={"Objects": expired, "Quiet": True}
            )
            if result.get("Errors"):
                raise OSError("Could not expire dataset audio cache objects")
        return page.get("NextContinuationToken")


def parquet_audio(source, row, column, *, inspect):
    with pq.ParquetFile(source) as parquet:
        schema = parquet.schema_arrow
        if column >= len(schema) or row >= parquet.metadata.num_rows:
            raise HTTPException(404, "数据页中没有指定的音频字段")
        field = schema.field(column)
        local_row = row
        for index in range(parquet.num_row_groups):
            group = parquet.metadata.row_group(index)
            if local_row < group.num_rows:
                break
            local_row -= group.num_rows

        binary = pa.types.is_binary(field.type) or pa.types.is_large_binary(field.type)
        nested = audio_struct(field)
        path = f"{field.name}.bytes" if nested else field.name
        if binary or nested:
            chunk = next(
                (
                    group.column(i)
                    for i in range(group.num_columns)
                    if group.column(i).path_in_schema == path
                ),
                None,
            )
            if chunk is None:
                raise ValueError("无法定位音频数据列")
            stats = chunk.statistics
            if stats is None or stats.null_count != group.num_rows:
                if inspect:
                    return None
                if chunk.total_uncompressed_size > MAX_AUDIO_COLUMN_BYTES:
                    raise PreviewLimit(
                        "音频列的行组超过播放准备上限。请使用较小的行组或独立音频文件。"
                    )
            elif nested:
                path = f"{field.name}.path"
            else:
                raise HTTPException(404, "当前数据行没有可播放的音频")
        elif not (
            pa.types.is_string(field.type) or pa.types.is_large_string(field.type)
        ):
            raise HTTPException(415, "此字段没有支持的音频")

        # 只读取目标列和行组。路径和字节分别处理，避免解压该行的其他列。
        columns = (
            [path, f"{field.name}.path"]
            if nested and path.endswith(".bytes")
            else [path]
        )
        for batch in parquet.iter_batches(
            batch_size=min(128, local_row + 1),
            row_groups=[index],
            columns=columns,
            use_threads=False,
        ):
            if local_row >= batch.num_rows:
                local_row -= batch.num_rows
                continue
            value = batch.column(0)[local_row].as_py()
            if nested and isinstance(value, dict):
                value.setdefault("bytes", None)
                value.setdefault("path", None)
            return playable_audio(value)
    raise HTTPException(404, "数据页中没有指定的音频字段")


def playable_audio(value):
    audio = audio_cell(value)
    if audio is None:
        raise HTTPException(415, "此字段没有支持的音频")
    if not audio.path and not audio.data:
        raise HTTPException(404, "当前数据行没有可播放的音频")
    return audio


def read_audio_cell(location, kind, row, column, member=None, *, inspect=False):
    bucket, key, size, native = location
    reader_args = (
        {"budget": MAX_AUDIO_COLUMN_BYTES + 8 * 1024**2}
        if kind == "parquet" and not inspect
        else {}
    )
    read_range = native.read if native else None
    with nullcontext() if native else closing(get_s3_client()) as s3:
        reader = ObjectReader(
            s3, bucket, key, size, read_range=read_range, **reader_args
        )
        if kind == "parquet":
            with reader:
                return parquet_audio(reader, row, column, inspect=inspect)
        with io.BufferedReader(reader, buffer_size=CHUNK_SIZE) as source:
            if kind == "tar":
                if not member:
                    raise HTTPException(422, "请从归档成员中选择音频")
                _, page = archive_page(source, row, 1, member)
            else:
                if member is not None:
                    raise HTTPException(422, "只可从 TAR 归档选择条目")
                page = read_table(source, kind, row, 1)
            try:
                value = page.rows[0][column]
            except IndexError as exc:
                raise HTTPException(404, "数据页中没有指定的音频字段") from exc
            return playable_audio(value)


def audio_error(exc):
    if isinstance(exc, HTTPException):
        return exc
    if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 404:
        return HTTPException(404, "当前版本没有可播放的音频")
    if isinstance(exc, ClientError) and exc.response["Error"]["Code"] in MISSING_OBJECT:
        return HTTPException(404, "当前版本没有可播放的音频")
    if isinstance(exc, PreviewLimit):
        return HTTPException(413, str(exc))
    if isinstance(
        exc, (httpx.HTTPError, BotoCoreError, ClientError, OSError, xet.StorageUnavailable)
    ):
        return HTTPException(503, "无法从对象存储读取音频")
    if isinstance(exc, (ValueError, pa.ArrowException, csv.Error, tarfile.TarError)):
        return HTTPException(422, "无法读取音频字段")
    return HTTPException(503, "暂时无法准备音频，请重试")


def byte_range(header, size):
    if header is None:
        return None
    match = re.fullmatch(r"bytes=([0-9]{0,20})-([0-9]{0,20})", header.strip(), re.I)
    if match and size > 0:
        first, last = match.groups()
        if first:
            start = int(first)
            end = min(int(last), size - 1) if last else size - 1
            if start <= end:
                return start, end
        elif last and int(last) > 0:
            return max(0, size - int(last)), size - 1
    raise HTTPException(
        416,
        "音频读取范围无效",
        headers={"Accept-Ranges": "bytes", "Content-Range": f"bytes */{size}"},
    )


def open_audio_stream(location, interval):
    bucket, key, size = location
    s3 = get_s3_client(connect_timeout=4, read_timeout=20, retries=1)
    args = {"Range": f"bytes={interval[0]}-{interval[1]}"} if interval else {}
    try:
        response = s3.get_object(Bucket=bucket, Key=key, **args)
        length = interval[1] - interval[0] + 1 if interval else size
        if response.get("ContentLength") != length or (
            interval
            and response.get("ContentRange")
            != f"bytes {interval[0]}-{interval[1]}/{size}"
        ):
            response["Body"].close()
            raise OSError("音频对象的区间响应不完整")
    except BaseException:
        s3.close()
        raise
    return s3, response["Body"]


class AudioStream(StreamingResponse):
    def __init__(self, s3, body, *, media_type, headers, status_code):
        super().__init__(
            iter(lambda: body.read(CHUNK_SIZE), b""),
            media_type=media_type,
            headers=headers,
            status_code=status_code,
        )
        self.s3 = s3
        self.body = body

    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            try:
                self.body.close()
            finally:
                self.s3.close()
