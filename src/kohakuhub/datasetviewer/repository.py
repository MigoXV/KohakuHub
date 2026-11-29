"""从授权的对象存储文件读取有界的数据集样本。许可证见本目录 LICENSE。"""

import base64
import csv
import io
import json
import math
import os
import posixpath
import re
import tarfile
import threading
from contextlib import closing
from dataclasses import dataclass
from itertools import islice

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq
from PIL import Image, UnidentifiedImageError

READ_BUDGET = 32 * 1024**2
MAX_MEMBER_BYTES = 8 * 1024**2
MAX_COLUMNS = 100
SQL_SAMPLE_ROWS = 2000
MAX_INLINE_IMAGE = 64 * 1024
INLINE_IMAGE_BUDGET = 512 * 1024
IMAGE_FORMATS = {"PNG": "png", "JPEG": "jpeg", "GIF": "gif", "WEBP": "webp"}
AUDIO_TYPES = {
    ".wav": "audio/wav",
    ".flac": "audio/flac",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".weba": "audio/webm",
}


class PreviewLimit(ValueError):
    """请求超出预览的读取范围。"""


@dataclass
class AudioCell:
    path: str
    media_type: str
    data: bytes | None = None


@dataclass
class AudioReference:
    path: str


def audio_cell(value):
    path = value if isinstance(value, str) else ""
    data = value if isinstance(value, bytes) else None
    if isinstance(value, dict) and "bytes" in value and "path" in value:
        path = value["path"] if isinstance(value["path"], str) else ""
        data = value["bytes"] if isinstance(value["bytes"], bytes) else None
    suffix = posixpath.splitext(path.split("?", 1)[0].split("#", 1)[0])[1].lower()
    media_type = AUDIO_TYPES.get(suffix)
    if data:
        header = data[:12]
        if header.startswith((b"RIFF", b"RF64", b"BW64")) and header[8:] == b"WAVE":
            media_type = "audio/wav"
        elif header.startswith(b"fLaC"):
            media_type = "audio/flac"
        elif header.startswith(b"OggS"):
            media_type = "audio/ogg"
        elif header.startswith(b"ID3"):
            media_type = "audio/mpeg"
    if media_type:
        return AudioCell(path, media_type, data)
    return None


def repository_audio_paths(table_path, path):
    """Resolve references within the same repository version."""
    if not path or ":" in path or "\\" in path or path.startswith("//"):
        raise ValueError("音频路径必须指向当前仓库中的文件")
    relative = posixpath.normpath(path.lstrip("/"))
    beside_table = posixpath.normpath(
        posixpath.join(posixpath.dirname(table_path), relative)
    )
    candidates = [relative] if path.startswith("/") else [beside_table, relative]
    paths = tuple(
        dict.fromkeys(
            p for p in candidates if p not in (".", "..") and not p.startswith("../")
        )
    )
    if not paths:
        raise ValueError("音频路径超出当前仓库")
    return paths


def file_format(path):
    lower = path.lower()
    if lower.endswith((".tar", ".tar.gz", ".tgz", ".tar.bz2", ".tar.xz")):
        return "tar"
    if lower.endswith(".ndjson"):
        return "jsonl"
    _, _, suffix = lower.rpartition(".")
    return suffix if suffix in {"csv", "tsv", "jsonl", "json", "parquet"} else None


def preview_priority(path, kind):
    name = posixpath.basename(path).lower()
    train = re.match(r"^train[._-]", name) or "train" in path.lower().split("/")[:-1]
    return kind == "tar", not train, kind != "parquet", path.casefold(), path


class ObjectReader(io.RawIOBase):
    """通过 SDK 按范围读取对象，跨 seek 累计限制传输量。"""

    def __init__(
        self, client, bucket, key, size, *, budget=READ_BUDGET, read_range=None
    ):
        super().__init__()
        self.client = client
        self.bucket = bucket
        self.key = key
        self.size = size
        self.position = 0
        self.bytes_read = 0
        self.budget = budget
        self.read_range = read_range

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=os.SEEK_SET):
        base = {os.SEEK_SET: 0, os.SEEK_CUR: self.position, os.SEEK_END: self.size}
        position = base[whence] + offset
        if position < 0:
            raise ValueError("无效的文件偏移")
        self.position = position
        return position

    def readinto(self, buffer):
        count = min(len(buffer), self.size - self.position)
        if count <= 0:
            return 0
        if self.bytes_read + count > self.budget:
            raise PreviewLimit(
                "本次预览达到 32 MiB 读取上限。可尝试 Parquet 或较小的分片。"
            )
        if self.read_range:
            data = self.read_range(self.position, count)
        else:
            response = self.client.get_object(
                Bucket=self.bucket,
                Key=self.key,
                Range=f"bytes={self.position}-{self.position + count - 1}",
            )
            with closing(response["Body"]) as body:
                if response["ContentLength"] != count:
                    raise OSError("对象的范围响应长度不匹配")
                data = body.read(count)
        if len(data) != count:
            raise OSError("对象的范围响应不完整")
        buffer[:count] = data
        self.position += count
        self.bytes_read += count
        return count


@dataclass
class TablePage:
    columns: list
    rows: list
    has_more: bool
    total: int | None = None
    column_count: int | None = None

    def result(self):
        images_left = INLINE_IMAGE_BUDGET
        rows = []
        for row in self.rows:
            cells = []
            for value in row:
                image = inline_image(value, images_left)
                if image is None:
                    cells.append(display_value(value))
                else:
                    url, byte_count = image
                    cells.append(url)
                    images_left -= byte_count
            rows.append(cells)
        return {
            "columns": self.columns,
            "rows": rows,
            "has_more": self.has_more,
            "total_rows": self.total,
            "column_count": (
                self.column_count
                if self.column_count is not None
                else len(self.columns)
            ),
        }


def inline_image(value, available):
    data = value
    if isinstance(value, dict):
        if set(value) != {"bytes", "path"}:
            return None
        data = value["bytes"]
    if not isinstance(data, bytes) or not 16 <= len(data) <= min(
        MAX_INLINE_IMAGE, available
    ):
        return None
    try:
        with Image.open(io.BytesIO(data), formats=list(IMAGE_FORMATS)) as image:
            if image.width * image.height > 4_000_000:
                return None
            kind = IMAGE_FORMATS[image.format]
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        return None
    encoded = base64.b64encode(data).decode("ascii")
    return f"data:image/{kind};base64,{encoded}", len(data)


def display_value(value):
    if isinstance(value, AudioReference):
        return {"type": "audio", "path": value.path, "deferred": True}
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, int):
        return value if abs(value) < 2**53 else str(value)
    if isinstance(value, float):
        return value if math.isfinite(value) else str(value)
    if isinstance(value, (bytes, dict)):
        audio = audio_cell(value)
        if audio:
            return {
                "type": "audio",
                "path": audio.path,
                "embedded": bool(audio.data),
            }
    if isinstance(value, bytes):
        return f"二进制 · {len(value)} 字节"
    if isinstance(value, dict) and isinstance(value.get("bytes"), bytes):
        # 大型内嵌媒体保留尺寸提示，避免为截断文本构造整段二进制 repr。
        path = value.get("path")
        if not isinstance(path, str) or not path:
            return f"二进制 · {len(value['bytes'])} 字节"
        value = path
    if isinstance(value, (dict, tuple, list)):
        value = json.dumps(value, ensure_ascii=False, default=str)
    value = str(value)
    return value if len(value) <= 1024 else value[:1024] + "…"


def unique_columns(columns):
    names = []
    used = set()
    for index, raw in enumerate(columns[:MAX_COLUMNS], 1):
        label = str(raw).strip()[:160] or f"column_{index}"
        name, n = label, 2
        while name.casefold() in used:
            name, n = f"{label}_{n}", n + 1
        used.add(name.casefold())
        names.append(name)
    return names


def audio_struct(field):
    kind = field.type
    if not pa.types.is_struct(kind):
        return False
    data, path = kind.get_field_index("bytes"), kind.get_field_index("path")
    return (
        data >= 0
        and path >= 0
        and (
            pa.types.is_binary(kind[data].type)
            or pa.types.is_large_binary(kind[data].type)
            or pa.types.is_null(kind[data].type)
        )
        and (
            pa.types.is_string(kind[path].type)
            or pa.types.is_large_string(kind[path].type)
            or pa.types.is_null(kind[path].type)
        )
    )


def parquet_audio_fields(schema):
    features = {}
    try:
        metadata = json.loads((schema.metadata or {}).get(b"huggingface", b"{}"))
        features = metadata["info"]["features"]
        if not isinstance(features, dict):
            features = {}
    except (ValueError, KeyError, TypeError, RecursionError):
        pass
    return {
        field.name
        for field in schema
        if audio_struct(field)
        and (
            (
                isinstance(features.get(field.name), dict)
                and features[field.name].get("_type") == "Audio"
            )
            or (field.name.casefold() == "audio" and field.name not in features)
        )
    }


def parquet_page(source, offset, limit, *, defer_audio=False):
    with pq.ParquetFile(source) as parquet:
        total = parquet.metadata.num_rows
        schema = parquet.schema_arrow
        original = schema.names
        audio_fields = parquet_audio_fields(schema) if defer_audio else set()
        projected = [
            f"{name}.path" if name in audio_fields else name
            for name in original[:MAX_COLUMNS]
        ]
        rows = []
        skip = offset
        for index in range(parquet.num_row_groups):
            group = parquet.metadata.row_group(index)
            if skip >= group.num_rows:
                skip -= group.num_rows
                continue
            size = group.total_byte_size - sum(
                col.total_uncompressed_size
                for col in (group.column(i) for i in range(group.num_columns))
                if any(col.path_in_schema == f"{name}.bytes" for name in audio_fields)
            )
            if size > 128 * 1024**2:
                raise PreviewLimit("此 Parquet 行组过大，建议上传行组较小的分片。")
            for batch in parquet.iter_batches(
                batch_size=min(limit, 128),
                row_groups=[index],
                columns=projected,
                use_threads=False,
            ):
                if skip >= batch.num_rows:
                    skip -= batch.num_rows
                    continue
                selected = batch.slice(skip, limit - len(rows))
                values = [
                    (
                        [
                            (
                                AudioReference(row.get("path") or "")
                                if row is not None
                                else None
                            )
                            for row in column.to_pylist()
                        ]
                        if name in audio_fields
                        else column.to_pylist()
                    )
                    for name, column in zip(selected.schema.names, selected.columns)
                ]
                rows.extend(zip(*values))
                skip = 0
                if len(rows) == limit:
                    break
            if len(rows) == limit:
                break
        return TablePage(
            unique_columns(original),
            rows,
            offset + len(rows) < total,
            total,
            len(original),
        )


def records_page(records, offset, limit, total=None):
    window = list(islice(records, offset, offset + limit + 1))
    records = [
        item if isinstance(item, dict) else {"value": item} for item in window[:limit]
    ]
    keys = list(dict.fromkeys(key for row in records for key in row))
    rows = [[item.get(key) for key in keys[:MAX_COLUMNS]] for item in records]
    return TablePage(unique_columns(keys), rows, len(window) > limit, total, len(keys))


def read_table(source, format, offset=0, limit=50, *, defer_audio=False):
    if format == "parquet":
        return parquet_page(source, offset, limit, defer_audio=defer_audio)
    wrapper = io.TextIOWrapper(source, encoding="utf-8-sig", newline="")
    try:
        if format == "json":
            raw = wrapper.read(MAX_MEMBER_BYTES + 1)
            if len(raw.encode("utf-8")) > MAX_MEMBER_BYTES:
                raise PreviewLimit(
                    "JSON 预览上限为 8 MiB。较大的文件可转为 JSONL 或 Parquet。"
                )
            data = json.loads(raw)
            records = data if isinstance(data, list) else [data]
            return records_page(records, offset, limit, len(records))
        if format == "jsonl":
            return records_page(
                (json.loads(line) for line in wrapper if line.strip()), offset, limit
            )
        reader = csv.reader(wrapper, delimiter="\t" if format == "tsv" else ",")
        header = next(reader, [])
        window = list(
            islice((row for row in reader if row), offset, offset + limit + 1)
        )
        width = min(len(header), MAX_COLUMNS)
        rows = [(row[:width] + [None] * width)[:width] for row in window[:limit]]
        return TablePage(
            unique_columns(header), rows, len(window) > limit, column_count=len(header)
        )
    finally:
        wrapper.detach()


def archive_page(source, offset, limit, member=None):
    """浏览归档，不把成员解压到磁盘。"""
    with tarfile.open(fileobj=source, mode="r:*") as archive:
        rows = []
        index = 0
        compressed = archive.fileobj is not source
        for entries, entry in enumerate(archive):
            if entries >= 10_000:
                raise PreviewLimit("当前归档的可浏览范围为前 10,000 个条目。")
            if compressed and entry.offset_data > 64 * 1024**2:
                raise PreviewLimit("此压缩归档超过预览解压上限。")
            if entry.isfile() and member == entry.name:
                format = file_format(entry.name)
                if not format or format == "tar" or entry.size > MAX_MEMBER_BYTES:
                    raise PreviewLimit(
                        "此归档条目无法预览。支持 8 MiB 以内的表格和 JSON 文件。"
                    )
                with archive.extractfile(entry) as stream:
                    return format, read_table(
                        io.BytesIO(stream.read()), format, offset, limit
                    )
            if entry.isfile():
                if member is None and index >= offset:
                    rows.append([entry.name, entry.size, file_format(entry.name)])
                    if len(rows) > limit:
                        break
                index += 1
            if compressed and entry.offset_data + entry.size > 64 * 1024**2:
                raise PreviewLimit("此压缩归档超过预览解压上限。")
        if member is not None:
            raise ValueError("找不到归档条目")
        return "tar", TablePage(
            ["条目", "字节数", "格式"], rows[:limit], len(rows) > limit
        )


def arrow_column(values, infer_text):
    values = [
        {"path": value.path} if isinstance(value, AudioReference) else value
        for value in values
    ]
    if infer_text:
        present = [v for v in values if v not in ("", None)]
        if present and all(re.fullmatch(r"-?(0|[1-9][0-9]{0,17})", v) for v in present):
            return pa.array([None if v in ("", None) else int(v) for v in values])
        if present and all(
            re.fullmatch(r"-?(0|[1-9][0-9]{0,17})\.[0-9]+", v) for v in present
        ):
            return pa.array([None if v in ("", None) else float(v) for v in values])
    try:
        return pa.array(values)
    except (pa.ArrowException, OverflowError):
        return pa.array([None if v is None else str(display_value(v)) for v in values])


def query_sample(page, query, limit, format):
    if not page.columns:
        raise ValueError("文件没有可查询的列")
    arrays = [
        arrow_column([row[index] for row in page.rows], format in {"csv", "tsv"})
        for index in range(len(page.columns))
    ]
    table = pa.Table.from_arrays(arrays, names=page.columns)
    if table.nbytes > READ_BUDGET:
        raise PreviewLimit("查询样本超过 32 MiB，请缩小文件分片。")
    with duckdb.connect(
        config={
            "enable_external_access": False,
            "autoinstall_known_extensions": False,
            "autoload_known_extensions": False,
            "memory_limit": "64MB",
            "max_temp_directory_size": "0B",
            "threads": 1,
        }
    ) as connection:
        connection.execute("SET lock_configuration = true")
        statements = connection.extract_statements(query)
        if len(statements) != 1 or statements[0].type != duckdb.StatementType.SELECT:
            raise ValueError("请输入一条只读 SELECT 查询")
        connection.register("dataset", table)
        timer = threading.Timer(5, connection.interrupt)
        timer.daemon = True
        timer.start()
        try:
            result = connection.sql(statements[0].query).limit(limit + 1)
            columns = [column[0] for column in result.description]
            rows = result.fetchall()
        finally:
            timer.cancel()
            timer.join()
    return TablePage(
        unique_columns(columns),
        [row[:MAX_COLUMNS] for row in rows[:limit]],
        len(rows) > limit,
        column_count=len(columns),
    )
