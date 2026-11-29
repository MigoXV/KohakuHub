"""Metadata and verifiable sizes for the local repository directory."""

import asyncio
import csv
import io
import json
import re
import struct
from dataclasses import dataclass
from math import prod
from pathlib import PurePosixPath

import yaml
from fsspec.utils import glob_translate

MODEL_DIMENSIONS = ("task", "library", "language", "license")
DATASET_DIMENSIONS = ("task", "modality", "format", "language", "license")
REPO_TYPES = {"model": MODEL_DIMENSIONS, "dataset": DATASET_DIMENSIONS}
MODALITIES = {
    "3d",
    "audio",
    "document",
    "geospatial",
    "image",
    "tabular",
    "text",
    "timeseries",
    "video",
}
TABLE_FORMATS = {"parquet", "csv", "tsv", "jsonl"}
DATA_FORMATS = TABLE_FORMATS | {"json", "arrow", "tar", "zip"}
README_LIMIT = 64 * 1024
FILE_LIMIT = 8 * 1024 * 1024
TOTAL_LIMIT = 32 * 1024 * 1024
MAX_SIZE = (1 << 53) - 1
MAX_FILES = 128
DTYPE_BYTES = {
    "BOOL": 1,
    "U8": 1,
    "I8": 1,
    "F8_E4M3": 1,
    "F8_E5M2": 1,
    "F16": 2,
    "BF16": 2,
    "I16": 2,
    "U16": 2,
    "F32": 4,
    "I32": 4,
    "U32": 4,
    "F64": 8,
    "I64": 8,
    "U64": 8,
}


class UnknownSize(ValueError):
    """The available representation cannot establish a complete size."""


class CardLoader(yaml.SafeLoader):
    pass


CardLoader.yaml_implicit_resolvers = {
    prefix: [
        (tag, pattern) for tag, pattern in resolvers if tag != "tag:yaml.org,2002:bool"
    ]
    for prefix, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}
CardLoader.add_implicit_resolver(
    "tag:yaml.org,2002:bool", re.compile(r"^(?:true|false)$", re.I), list("tTfF")
)


@dataclass
class DatasetFiles:
    paths: list[str]
    config: str | None = None
    separator: str | None = None


def parse_card(raw: bytes) -> dict:
    try:
        lines = raw.decode("utf-8-sig", errors="replace").splitlines()
        if not lines or lines[0].strip() != "---":
            return {}
        end = next(i for i, line in enumerate(lines[1:], 1) if line.strip() == "---")
        metadata = yaml.load("\n".join(lines[1:end]), Loader=CardLoader)
    except (StopIteration, yaml.YAMLError, RecursionError):
        return {}
    return metadata if isinstance(metadata, dict) else {}


def values(value):
    candidates = value if isinstance(value, list) else [value]
    return {
        item.strip().lower()
        for item in candidates[:256]
        if isinstance(item, str) and re.fullmatch(r"[\w][\w.+-]{0,95}", item.strip())
    }


def format_of(path):
    return PurePosixPath(path).suffix.lower().removeprefix(".")


def _table_format(path):
    kind = format_of(path)
    return "jsonl" if kind == "ndjson" else kind


def card_facets(repo_type, card, paths):
    facets = {
        "language": values(card.get("language")),
        "license": values(card.get("license")),
    }
    if repo_type == "model":
        facets["task"] = values(card.get("pipeline_tag"))
        facets["library"] = values(card.get("library_name"))
    else:
        facets["task"] = values(card.get("task_categories"))
        facets["modality"] = MODALITIES & (
            values(card.get("modality")) | values(card.get("tags"))
        )
        facets["format"] = {format_of(path) for path in paths} & DATA_FORMATS
    return facets


def _dataset_config(card):
    configs = card.get("configs")
    if not configs:
        return None
    if not isinstance(configs, list) or not all(
        isinstance(config, dict) for config in configs
    ):
        raise UnknownSize()
    if len(configs) == 1:
        return configs[0]
    defaults = [
        config
        for config in configs
        if config.get("default") is True or config.get("config_name") == "default"
    ]
    if len(defaults) != 1:
        raise UnknownSize()
    return defaults[0]


def _local_pattern(pattern):
    if not isinstance(pattern, str) or not pattern or len(pattern) > 512:
        raise UnknownSize()
    path = PurePosixPath(pattern)
    if path.is_absolute() or ".." in path.parts or ":" in pattern:
        raise UnknownSize()
    return str(path)


def dataset_path_matcher(directory, pattern):
    return re.compile(
        glob_translate(
            str(PurePosixPath(_local_pattern(directory)) / _local_pattern(pattern))
        )
    )


def _configured_files(config, paths, *, is_data=None):
    directory = _local_pattern(config.get("data_dir", "."))
    files = config.get("data_files")
    if files is None:
        if directory == ".":
            raise UnknownSize()
        return [
            path
            for path in paths
            if path.startswith(directory + "/")
            and (is_data(path) if is_data else format_of(path) in DATA_FORMATS)
        ]
    entries = files if isinstance(files, list) else [files]
    selected = set()
    for entry in entries:
        pattern = entry.get("path") if isinstance(entry, dict) else entry
        for value in pattern if isinstance(pattern, list) else [pattern]:
            matcher = dataset_path_matcher(directory, value)
            matched = {path for path in paths if matcher.fullmatch(path)}
            if not matched:
                raise UnknownSize()
            selected.update(matched)
    return sorted(selected)


DATA_PAYLOAD_FORMATS = DATA_FORMATS | {
    "ndjson",
    "jpg",
    "jpeg",
    "png",
    "webp",
    "gif",
    "bmp",
    "tif",
    "tiff",
    "wav",
    "mp3",
    "flac",
    "ogg",
    "opus",
    "m4a",
    "mp4",
    "webm",
    "avi",
    "mov",
    "feather",
    "npy",
    "npz",
    "h5",
    "hdf5",
    "tfrecord",
}


def _is_dataset_payload(path):
    return format_of(path) in DATA_PAYLOAD_FORMATS or path.lower().endswith(
        (".tar.gz", ".tgz", ".tar.bz2", ".tar.xz", ".csv.gz", ".jsonl.gz")
    )


def dataset_data_bytes(card, files):
    """Sum the stored bytes of the data payload across all local configs."""
    configs = card.get("configs")
    if configs is not None:
        if not isinstance(configs, list) or not configs:
            raise UnknownSize()
        paths = set()
        for config in configs:
            if not isinstance(config, dict):
                raise UnknownSize()
            data_files = config.get("data_files")
            if isinstance(data_files, dict) and "path" not in data_files:
                data_files = list(data_files.values())
                data_files = [
                    pattern
                    for entry in data_files
                    for pattern in (entry if isinstance(entry, list) else [entry])
                ]
            implicit = data_files is None and config.get("data_dir", ".") == "."
            if implicit:
                if len(configs) > 1:
                    raise UnknownSize()
                paths.update(_inferred_payload_paths(files))
                continue
            selected = _configured_files(
                {**config, "data_files": data_files}, files, is_data=_is_dataset_payload
            )
            if not selected:
                raise UnknownSize()
            paths.update(selected)
    else:
        paths = _inferred_payload_paths(files)
    if not paths or any(
        type(files[path]) is not int or files[path] < 0 for path in paths
    ):
        raise UnknownSize()
    total = sum(files[path] for path in paths)
    if total > MAX_SIZE:
        raise UnknownSize()
    return total


def _inferred_payload_paths(files):
    excluded = {"docs", "examples", "example", "samples", "sample", "assets", ".github"}
    metadata_files = {
        "dataset_info.json",
        "dataset_infos.json",
        "dataset_dict.json",
        "state.json",
        "config.json",
        "metadata.json",
    }
    return {
        path
        for path in files
        if _is_dataset_payload(path)
        and PurePosixPath(path).name.lower() not in metadata_files
        and not excluded.intersection(PurePosixPath(path.lower()).parts[:-1])
    }


def dataset_files(card, paths):
    config = _dataset_config(card)
    if config:
        name = config.get("config_name")
        if not isinstance(name, str) or not name.strip() or len(name) > 128:
            raise UnknownSize()
        sep = config.get("sep")
        if sep is not None and (not isinstance(sep, str) or len(sep) != 1):
            raise UnknownSize()
        header = config.get("header", "infer")
        if (
            isinstance(header, bool)
            or header not in ("infer", 0)
            or config.get("encoding", "utf-8") not in ("utf-8", "utf-8-sig")
        ):
            raise UnknownSize()
        return DatasetFiles(_configured_files(config, paths), name, sep)
    candidates = [
        path
        for path in paths
        if format_of(path) in DATA_FORMATS
        and ("/" not in path or path.startswith("data/"))
        and not any(
            part.lower() in {"example", "examples", "sample", "samples"}
            for part in PurePosixPath(path).parts
        )
    ]
    if len(candidates) > 1:
        if len({format_of(path) for path in candidates}) != 1:
            raise UnknownSize()
        if not all(
            re.fullmatch(
                r"(train|test|validation|valid|dev)(?:[-_.].*)?",
                PurePosixPath(path).stem,
                re.I,
            )
            or any(
                part in {"train", "test", "validation", "valid", "dev"}
                for part in PurePosixPath(path).parts[:-1]
            )
            for path in candidates
        ):
            raise UnknownSize()
    return DatasetFiles(sorted(candidates))


def _unique_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise UnknownSize()
    return result


def _object(raw):
    try:
        data = json.loads(raw, object_pairs_hook=_unique_object)
    except (ValueError, RecursionError) as exc:
        raise UnknownSize() from exc
    if not isinstance(data, dict):
        raise UnknownSize()
    return data


async def read_safetensors_header(path, files, read):
    size = files[path]
    if type(size) is not int or size <= 8:
        raise UnknownSize()
    header_length = int.from_bytes(await read(path, 0, 8), "little")
    if not 0 < header_length <= min(FILE_LIMIT, size - 8):
        raise UnknownSize()
    data_start = 8 + header_length
    header = _object(await read(path, 8, header_length))
    metadata = header.pop("__metadata__", None)
    if metadata is not None and (
        not isinstance(metadata, dict)
        or not all(isinstance(value, str) for value in metadata.values())
    ):
        raise UnknownSize()

    tensors = {}
    offsets = []
    for name, tensor in header.items():
        if not name or not isinstance(tensor, dict):
            raise UnknownSize()
        dtype, shape, bounds = (
            tensor.get(key) for key in ("dtype", "shape", "data_offsets")
        )
        if (
            not isinstance(dtype, str)
            or not dtype
            or not isinstance(shape, list)
            or len(shape) > 16
            or not all(type(d) is int and 0 <= d <= MAX_SIZE for d in shape)
            or not isinstance(bounds, list)
            or len(bounds) != 2
            or not all(type(d) is int and 0 <= d <= size - data_start for d in bounds)
            or bounds[0] > bounds[1]
        ):
            raise UnknownSize()
        count = prod(shape)
        if dtype in DTYPE_BYTES and bounds[1] - bounds[0] != count * DTYPE_BYTES[dtype]:
            raise UnknownSize()
        tensors[name] = {"dtype": dtype, "shape": shape, "data_offsets": bounds}
        offsets.append(bounds)
    position = 0
    for start, stop in sorted(offsets):
        if start != position:
            raise UnknownSize()
        position = stop
    if not tensors or position != size - data_start:
        raise UnknownSize()
    return metadata, tensors, data_start


async def is_packed_int4(files, read):
    if "config.json" not in files:
        return False
    size = files["config.json"]
    if type(size) is not int or not 0 < size <= FILE_LIMIT:
        raise UnknownSize()
    config = _object(await read("config.json", 0, size))
    quantization = config.get("quantization_config") or config.get("quantization")
    if not quantization:
        return False
    if (
        not isinstance(quantization, dict)
        or quantization.get("quant_method") != "compressed-tensors"
        or quantization.get("format") != "pack-quantized"
    ):
        raise UnknownSize()
    groups = quantization.get("config_groups")
    if not isinstance(groups, dict) or not all(
        isinstance(group, dict) for group in groups.values()
    ):
        raise UnknownSize()
    schemes = [
        group["weights"]
        for group in groups.values()
        if group.get("weights") is not None
    ]
    if not schemes or not all(
        isinstance(scheme, dict)
        and scheme.get("type") == "int"
        and scheme.get("num_bits") == 4
        for scheme in schemes
    ):
        raise UnknownSize()
    return True


async def _packed_int4_shapes(path, tensors, data_start, packed, read):
    ranges = []
    for name in packed:
        companion = tensors.get(name.removesuffix("weight_packed") + "weight_shape")
        if (
            companion is None
            or companion["dtype"] != "I64"
            or companion["shape"] != [2]
            or tensors[name]["dtype"] != "I32"
            or name.removesuffix("weight_packed") + "weight" in tensors
        ):
            raise UnknownSize()
        start, stop = companion["data_offsets"]
        ranges.append((start, stop, name))

    batches = []
    for start, stop, name in sorted(ranges):
        if (
            batches
            and start == batches[-1][-1][1]
            and stop - batches[-1][0][0] <= FILE_LIMIT
        ):
            batches[-1].append((start, stop, name))
        else:
            batches.append([(start, stop, name)])
    if len(batches) > MAX_FILES:
        raise UnknownSize()

    shapes = {}
    for batch in batches:
        offset = batch[0][0]
        block = await read(path, data_start + offset, batch[-1][1] - offset)
        for start, stop, name in batch:
            rows, cols = struct.unpack("<qq", block[start - offset : stop - offset])
            if (
                rows <= 0
                or cols <= 0
                or tensors[name]["shape"] != [rows, (cols + 7) // 8]
            ):
                raise UnknownSize()
            shapes[name] = [rows, cols]
    return shapes


async def safetensors_parameters(path, tensors, data_start, packed_int4, read):
    packed = {name for name in tensors if name.rsplit(".", 1)[-1] == "weight_packed"}
    if (packed and not packed_int4) or any(
        tensor["dtype"] not in DTYPE_BYTES
        or name.rsplit(".", 1)[-1] in {"qweight", "qzeros", "weight_scale_inv"}
        for name, tensor in tensors.items()
    ):
        raise UnknownSize()
    shapes = await _packed_int4_shapes(path, tensors, data_start, packed, read)
    auxiliary = {
        name.removesuffix("weight_packed") + suffix
        for name in packed
        for suffix in (
            "weight_shape",
            "weight_scale",
            "weight_zero_point",
            "weight_g_idx",
        )
    }
    if packed_int4 and any(
        name.rsplit(".", 1)[-1]
        in {
            "weight_packed",
            "weight_shape",
            "weight_scale",
            "weight_zero_point",
            "weight_g_idx",
        }
        and name not in packed
        and name not in auxiliary
        for name in tensors
    ):
        raise UnknownSize()

    counts = {
        name: 0 if name in auxiliary else prod(shapes.get(name, tensor["shape"]))
        for name, tensor in tensors.items()
    }
    if sum(counts.values()) > MAX_SIZE:
        raise UnknownSize()
    return counts, shapes


async def model_weights_summary(files, read):
    index = "model.safetensors.index.json"
    if index not in files:
        alternative_indexes = [
            path for path in files if path.lower().endswith(".safetensors.index.json")
        ]
        if "model.safetensors" in files:
            index = None
        elif len(alternative_indexes) > 1:
            raise UnknownSize()
        else:
            index = next(iter(alternative_indexes), None)
    if index is not None:
        if type(files[index]) is not int or not 0 < files[index] <= FILE_LIMIT:
            raise UnknownSize()
        data = _object(await read(index, 0, files[index]))
        weights = data.get("weight_map")
        if not isinstance(weights, dict) or not weights:
            raise UnknownSize()
        shards = {}
        for name, path in weights.items():
            path = str(PurePosixPath(index).parent / _local_pattern(path))
            if path not in files or format_of(path) != "safetensors":
                raise UnknownSize()
            shards.setdefault(path, set()).add(name)
        if len(shards) > MAX_FILES:
            raise UnknownSize()
    else:
        candidates = [path for path in files if format_of(path) == "safetensors"]
        path = "model.safetensors" if "model.safetensors" in candidates else None
        if (
            path is None
            and len(candidates) == 1
            and not re.search(r"-\d+-of-\d+\.safetensors$", candidates[0])
        ):
            path = candidates[0]
        if path is None:
            raise UnknownSize()
        shards = {path: None}
    packed_int4 = await is_packed_int4(files, read)
    parameters = {}
    for path, names in sorted(shards.items()):
        _, tensors, data_start = await read_safetensors_header(path, files, read)
        if names is not None and tensors.keys() != names:
            raise UnknownSize()
        counts, _ = await safetensors_parameters(
            path, tensors, data_start, packed_int4, read
        )
        for name, count in counts.items():
            if count:
                dtype = tensors[name]["dtype"]
                parameters[dtype] = parameters.get(dtype, 0) + count
    total = sum(parameters.values())
    if total > MAX_SIZE:
        raise UnknownSize()
    return {"total": total, "parameters": parameters}


async def model_size(files, read):
    # Keep the discovery index scoped to the canonical model or root weights.
    if "model.safetensors.index.json" not in files:
        files = {
            path: size
            for path, size in files.items()
            if path == "config.json"
            or ("/" not in path and format_of(path) == "safetensors")
        }
    return (await model_weights_summary(files, read))["total"]


def _parquet_rows(raw):
    import pyarrow.parquet as parquet

    try:
        return parquet.read_metadata(io.BytesIO(b"PAR1" + raw)).num_rows
    except (ValueError, OSError) as exc:
        raise UnknownSize() from exc


def _text_rows(raw, kind, separator):
    try:
        source = io.StringIO(raw.decode("utf-8-sig"), newline="")
        if kind == "jsonl":
            return sum(1 for line in source if line.strip() and _jsonl_row(line))
        rows = csv.reader(
            source, delimiter=separator or ("\t" if kind == "tsv" else ","), strict=True
        )
        header = next((row for row in rows if row), None)
        if header is None:
            return 0
        count = 0
        for row in rows:
            if not row:
                continue
            if len(row) != len(header):
                raise UnknownSize()
            count += 1
        return count
    except (UnicodeError, csv.Error, ValueError, RecursionError) as exc:
        raise UnknownSize() from exc


def _jsonl_row(line):
    if not isinstance(json.loads(line), dict):
        raise UnknownSize()
    return True


async def dataset_size(selection, files, read):
    paths = selection.paths
    if (
        not paths
        or len(paths) > MAX_FILES
        or any(
            _table_format(path) not in TABLE_FORMATS
            or type(files.get(path)) is not int
            or files[path] < 0
            for path in paths
        )
    ):
        raise UnknownSize()
    total = 0
    for path in paths:
        kind = _table_format(path)
        size = files[path]
        if kind == "parquet":
            trailer = await read(path, size - 8, 8)
            length = int.from_bytes(trailer[:4], "little")
            if trailer[4:] != b"PAR1" or not 0 < length <= min(
                FILE_LIMIT - 8, size - 12
            ):
                raise UnknownSize()
            total += await asyncio.to_thread(
                _parquet_rows, await read(path, size - length - 8, length + 8)
            )
        elif size:
            total += await asyncio.to_thread(
                _text_rows, await read(path, 0, size), kind, selection.separator
            )
    if not 0 <= total <= MAX_SIZE:
        raise UnknownSize()
    return total
