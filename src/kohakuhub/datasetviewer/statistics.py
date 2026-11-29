"""有界的划分统计。保留原行定位，排序键与表头使用相同的统计口径。"""

import csv
import io
import json
import math
import sys
import wave
from collections import Counter
from dataclasses import dataclass

import pyarrow as pa
import pyarrow.parquet as pq

from kohakuhub.datasetviewer.repository import (
    MAX_COLUMNS,
    PreviewLimit,
    TablePage,
    arrow_column,
    parquet_audio_fields,
    read_table,
    unique_columns,
)

MAX_PROFILE_ROWS = 20000
MAX_PROFILE_CELLS = 120000
MAX_PROFILE_SHARDS = 64
MEDIA_GROUP_BYTES = 2 * 1024**2
DURATION_FIELDS = ("duration_seconds", "duration_s", "duration_ms")
MEASUREMENT_FIELDS = (*DURATION_FIELDS, "sample_rate")
MEASUREMENT_SUFFIXES = tuple(f"_{field}" for field in MEASUREMENT_FIELDS)


def finite_number(value):
    if isinstance(value, bool) or value is None:
        return None
    try:
        number = float(value)
    except (ValueError, TypeError, OverflowError):
        return None
    return number if math.isfinite(number) else None


def duration(value):
    """Read container metadata; duration never depends on a guessed bitrate."""
    data = value.get("bytes") if isinstance(value, dict) else value
    if not isinstance(data, bytes):
        return None
    if data[:4] == b"fLaC" and len(data) >= 42 and data[4] & 0x7F == 0:
        info = int.from_bytes(data[18:26], "big")
        rate, count = info >> 44, info & ((1 << 36) - 1)
        return count / rate if rate and count else None
    try:
        with wave.open(io.BytesIO(data)) as stream:
            return stream.getnframes() / stream.getframerate()
    except (wave.Error, EOFError, ZeroDivisionError):
        return None


def schema_fields(schema):
    try:
        features = json.loads((schema.metadata or {}).get(b"huggingface", b"{}"))[
            "info"
        ]["features"]
    except (KeyError, ValueError, TypeError, RecursionError):
        features = {}
    fields = {}
    audios = parquet_audio_fields(schema)
    for f in list(schema)[:MAX_COLUMNS]:
        feature = features.get(f.name) if isinstance(features, dict) else None
        feature = feature if isinstance(feature, dict) else {}
        kind = feature.get("_type")
        typ = f.type
        if kind in ("Image", "Audio", "ClassLabel"):
            label = kind
        elif f.name in audios:
            label = "Audio"
        elif (
            pa.types.is_integer(typ)
            or pa.types.is_floating(typ)
            or pa.types.is_boolean(typ)
        ):
            label = {pa.float64(): "float64", pa.float32(): "float32"}.get(
                typ, str(typ)
            )
        elif pa.types.is_string(typ) or pa.types.is_large_string(typ):
            label = "string"
        else:
            label = "structured"
        fields[f.name] = (label, feature.get("names", []))
    return fields


def parquet_profile(source, cap, cell_budget):
    with pq.ParquetFile(source) as pf:
        fields = schema_fields(pf.schema_arrow)
        names = list(fields)
        types = [v[0] for v in fields.values()]
        limit = min(cap, cell_budget // max(1, len(fields)))
        values = []
        complete = True
        for g in range(pf.num_row_groups):
            if len(values) >= limit:
                break
            group = pf.metadata.row_group(g)
            columns = [group.column(i) for i in range(group.num_columns)]
            footprint = {
                name: sum(
                    c.total_uncompressed_size
                    for c in columns
                    if c.path_in_schema == name
                    or c.path_in_schema.startswith(name + ".")
                )
                for name in names
            }
            read = [
                name
                for name, (typ, _) in fields.items()
                if typ not in ("Audio", "Image", "structured")
            ]
            audios = [name for name in names if fields[name][0] == "Audio"]
            companions = {}
            for name in audios:
                candidates = [f"{name}_{field}" for field in DURATION_FIELDS]
                if name.endswith("_audio"):
                    prefix = name.removesuffix("_audio")
                    candidates += [f"{prefix}_{field}" for field in DURATION_FIELDS]
                if len(audios) == 1:
                    candidates.extend(DURATION_FIELDS)
                companions[name] = next(
                    (
                        c
                        for c in candidates
                        if c in read
                        and (
                            fields[c][0] == "string"
                            or fields[c][0].startswith(("float", "int", "uint"))
                        )
                    ),
                    None,
                )
                companion = companions[name]
                if (not companion or fields[companion][0] == "string") and footprint[
                    name
                ] <= MEDIA_GROUP_BYTES:
                    read.append(name)
            if sum(footprint[n] for n in read) > 64 * 1024**2:
                complete = False
                break
            try:
                for batch in pf.iter_batches(
                    batch_size=min(128, limit),
                    columns=read,
                    row_groups=[g],
                    use_threads=False,
                ):
                    count = min(limit - len(values), batch.num_rows)
                    # Zero-column reads still have a row count in Arrow.
                    for record in batch.slice(0, count).to_pylist():
                        row = []
                        for name, (typ, labels) in fields.items():
                            v = record.get(name)
                            if typ == "Audio":
                                companion = companions[name]
                                seconds = (
                                    finite_number(record.get(companion))
                                    if companion
                                    else None
                                )
                                if seconds is None or seconds < 0:
                                    v = duration(v)
                                else:
                                    v = (
                                        seconds / 1000
                                        if companion.endswith("_ms")
                                        else seconds
                                    )
                            elif (
                                typ == "ClassLabel"
                                and isinstance(v, int)
                                and isinstance(labels, list)
                            ):
                                v = labels[v] if 0 <= v < len(labels) else None
                            row.append(v)
                        values.append(row)
                    if len(values) >= limit:
                        break
            except PreviewLimit:
                complete = False
                break
        return (
            unique_columns(names),
            types,
            values,
            complete and len(values) == pf.metadata.num_rows,
        )


def text_sample(source, kind, limit, cell_budget):
    """Keep successfully read CSV/JSONL records when the byte budget ends mid-stream."""
    wrapper = io.TextIOWrapper(source, encoding="utf-8-sig", newline="")
    rows, names = [], []
    partial = False
    try:
        if kind == "jsonl":
            records = (json.loads(line) for line in wrapper if line.strip())
        else:
            reader = csv.reader(wrapper, delimiter="\t" if kind == "tsv" else ",")
            names = unique_columns(next(reader, []))
            records = (row for row in reader if row)
        try:
            for record in records:
                if kind == "jsonl":
                    record = record if isinstance(record, dict) else {"value": record}
                    for name in record:
                        if name not in names and len(names) < MAX_COLUMNS:
                            names.append(name)
                if len(rows) >= limit or (len(rows) + 1) * len(names) > cell_budget:
                    partial = True
                    break
                rows.append(record)
        except PreviewLimit:
            partial = True
        if kind == "jsonl":
            rows = [[row.get(n) for n in names] for row in rows]
        else:
            rows = [
                (row[: len(names)] + [None] * len(names))[: len(names)] for row in rows
            ]
        return TablePage(unique_columns(names), rows, partial)
    finally:
        wrapper.detach()


def profile_file(source, kind, limit, cell_budget=MAX_PROFILE_CELLS):
    if kind == "parquet":
        return parquet_profile(source, limit, cell_budget)
    page = (
        text_sample(source, kind, limit, cell_budget)
        if kind in ("csv", "tsv", "jsonl")
        else read_table(source, kind, limit=limit)
    )
    cap = min(limit, cell_budget // max(1, len(page.columns)))
    rows = [list(row) for row in page.rows[:cap]]
    types = []
    for i in range(len(page.columns)):
        values = [row[i] for row in rows]
        array = arrow_column(values, kind in ("csv", "tsv"))
        if any(isinstance(v, (list, dict, bytes)) for v in values):
            label = "structured"
            for row in rows:
                row[i] = None
        else:
            label = schema_fields(pa.schema([("value", array.type)]))["value"][0]
            for row, v in zip(rows, array.to_pylist()):
                row[i] = v
        types.append(label)
    return page.columns, types, rows, not page.has_more and len(rows) == len(page.rows)


def histogram(values):
    low, high = min(values), max(values)
    if low == high:
        return {"min": low, "max": high, "bins": [len(values)], "edges": [low, high]}
    integer = all(isinstance(v, int) for v in values)
    # Integral buckets have integral boundaries and include the final endpoint.
    step = max(1, (high - low + 9) // 10) if integer else (high - low) / 10
    if not math.isfinite(step) or not step:
        return {}
    bins_count = min(10, math.ceil((high - low) / step))
    bins = [0] * bins_count
    for v in values:
        bins[
            min(bins_count - 1, int((v - low) // step if integer else (v - low) / step))
        ] += 1
    return {
        "min": low,
        "max": high,
        "bins": bins,
        "edges": [low + step * i for i in range(bins_count)] + [high],
    }


def column_summary(typ, values, partial):
    valid = [
        v
        for v in values
        if v is not None and not (isinstance(v, float) and not math.isfinite(v))
    ]
    kind = "unavailable"
    chart = {}
    if typ in ("string", "ClassLabel", "bool") and valid:
        counts = Counter(valid)
        if (
            typ != "string"
            or len(counts) <= 10
            or (len(counts) < 1000 and len(counts) <= len(valid) * 0.2)
        ):
            kind = "classes"
            top = counts.most_common(10)
            chart = {
                "unique": len(counts),
                "frequencies": top,
                "other": len(valid) - sum(n for _, n in top),
            }
        else:
            kind = "lengths"
            chart = histogram([len(v) for v in valid])
    elif valid and (
        typ == "Audio" or typ.startswith(("int", "uint", "float", "double"))
    ):
        kind = "duration" if typ == "Audio" else "numeric"
        chart = histogram(valid)
    unavailable = len(values) - len(valid)
    sortable = bool(chart) and not partial and not (typ == "Audio" and unavailable)
    reason = (
        "统计为抽样，无法对整个划分排序"
        if partial
        else (
            "没有完整的音频时长" if typ == "Audio" and unavailable else "没有可排序的值"
        )
    )
    return {
        "type": typ.lower() if typ in ("Image", "Audio") else typ,
        "kind": kind,
        "missing": unavailable,
        "sortable": sortable,
        "reason": None if sortable else reason,
        **chart,
    }


@dataclass
class SplitProfile:
    columns: list
    rows: list
    locations: list
    summaries: dict
    partial: bool

    def public(self):
        return {
            "columns": self.summaries,
            "row_count": len(self.rows),
            "partial": self.partial,
        }

    def ordered(self, column, descending, offset, limit):
        summary = self.summaries.get(column)
        if not summary or not summary["sortable"]:
            raise ValueError(summary["reason"] if summary else "当前划分没有此列")
        col = self.columns.index(column)
        present, missing = [], []
        for index, row in enumerate(self.rows):
            value = row[col]
            if value is None or isinstance(value, float) and not math.isfinite(value):
                missing.append(index)
            else:
                present.append(
                    (index, len(value) if summary["kind"] == "lengths" else value)
                )
        present.sort(key=lambda item: item[1], reverse=descending)
        order = [i for i, _ in present] + missing
        return [self.locations[i] for i in order[offset : offset + limit]]


def combine(parts, partial=False):
    names = list(dict.fromkeys(n for _, columns, _, _, _ in parts for n in columns))[
        :MAX_COLUMNS
    ]
    remaining_bytes = 8 * 1024**2
    row_limit = MAX_PROFILE_CELLS // max(1, len(names))
    rows, locations = [], []
    kinds = {name: set() for name in names}
    for path, columns, types, values, complete in parts:
        indexes = {name: i for i, name in enumerate(columns)}
        for name, typ in zip(columns, types):
            if name in kinds:
                kinds[name].add(typ)
        for i, row in enumerate(values):
            projected = [row[indexes[n]] if n in indexes else None for n in names]
            remaining_bytes -= sys.getsizeof(projected) + sum(
                sys.getsizeof(v) for v in projected
            )
            if remaining_bytes < 0 or len(rows) >= row_limit:
                partial = True
                break
            rows.append(projected)
            locations.append((path, i))
        partial |= not complete
    summaries = {}
    for i, n in enumerate(names):
        types = kinds[n]
        typ = next(iter(types)) if len(types) == 1 else "mixed"
        values = [row[i] for row in rows]
        if typ == "string" and (
            n in MEASUREMENT_FIELDS or n.endswith(MEASUREMENT_SUFFIXES)
        ):
            numbers = [finite_number(value) for value in values]
            # The profile uses numeric keys while the table keeps its stored strings.
            if any(value is not None for value in numbers) and all(
                value is None or number is not None
                for value, number in zip(values, numbers)
            ):
                for row, number in zip(rows, numbers):
                    row[i] = number
                summaries[n] = {
                    **column_summary("float64", numbers, partial),
                    "type": typ,
                }
                continue
        summaries[n] = column_summary(typ, values, partial)
    return SplitProfile(names, rows, locations, summaries, partial)
