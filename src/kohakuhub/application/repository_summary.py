"""Read repository overview statistics from a single committed revision."""

from functools import partial

import httpx
from botocore.exceptions import BotoCoreError, ClientError
from cachetools import TTLCache

from kohakuhub.application.discovery import (
    RevisionReader,
    read_repository_card,
    revision_objects,
)
from kohakuhub.datasetviewer.repository import file_format, preview_priority
from kohakuhub.datasetviewer.selection import preview_subsets
from kohakuhub.domain.discovery import (
    DatasetFiles,
    UnknownSize,
    dataset_data_bytes,
    dataset_size,
    is_packed_int4,
    model_weights_summary,
    read_safetensors_header,
    safetensors_parameters,
)
from kohakuhub.infrastructure import xet

_summaries = TTLCache(maxsize=256, ttl=300)


async def _default_row_count(card, files, read):
    candidates = [
        {"path": path, "format": kind}
        for path in files
        if (kind := file_format(path)) and kind != "tar"
    ]
    if not candidates:
        return None
    subsets = preview_subsets(card, candidates)
    if subsets:
        subset = subsets[0]
        split = subset["splits"][0]
        configs = card.get("configs") or []
        separator = next(
            (
                c.get("sep")
                for c in configs
                if isinstance(c, dict) and c.get("config_name") == subset["name"]
            ),
            None,
        )
        if separator is not None and (
            not isinstance(separator, str) or len(separator) != 1
        ):
            raise UnknownSize()
        rows = await dataset_size(
            DatasetFiles(split["files"], subset["name"], separator), files, read
        )
        return {"subset": subset["name"], "split": split["name"], "rows": rows}
    path = min(
        candidates, key=lambda file: preview_priority(file["path"], file["format"])
    )["path"]
    rows = await dataset_size(DatasetFiles([path]), files, read)
    return {"file": path, "rows": rows}


async def repository_revision_summary(repo, client, storage, commit):
    key = (repo.id, storage, commit)
    cached = _summaries.get(key)
    if cached is not None:
        return cached

    result = (
        {"safetensors": None}
        if repo.repo_type == "model"
        else {"dataset_size_bytes": None, "default_row_count": None}
    )
    objects, complete = await revision_objects(client, storage, commit)
    if not complete:
        return result

    files = {path: item.get("size_bytes") for path, item in objects.items()}
    reader = RevisionReader(
        objects, repo, partial(client.stat_object, repository=storage, ref=commit)
    )
    if repo.repo_type == "model":
        try:
            result["safetensors"] = await model_weights_summary(files, reader.read)
        except UnknownSize:
            pass
    else:
        card = await read_repository_card(reader, files)
        try:
            result["dataset_size_bytes"] = dataset_data_bytes(card, files)
        except UnknownSize:
            pass
        try:
            result["default_row_count"] = await _default_row_count(
                card, files, reader.read
            )
        except UnknownSize:
            pass
        except (
            httpx.HTTPError,
            ClientError,
            BotoCoreError,
            OSError,
            xet.StorageUnavailable,
        ):
            return result
    _summaries[key] = result
    return result


async def repository_file_safetensors(repo, client, storage, commit, path):
    stat = partial(client.stat_object, repository=storage, ref=commit)
    try:
        obj = await stat(path=path)
    except httpx.HTTPStatusError as error:
        if error.response.status_code == 404:
            raise FileNotFoundError(path) from error
        raise
    objects = {path: obj}
    sizes = {path: obj["size_bytes"]}
    reader = RevisionReader(objects, repo, stat)
    metadata, tensors, data_start = await read_safetensors_header(
        path, sizes, reader.read
    )
    total = None
    try:
        if repo.repo_type == "model":
            try:
                config = await stat(path="config.json")
            except httpx.HTTPStatusError as error:
                if error.response.status_code != 404:
                    raise
            else:
                objects["config.json"] = config
                sizes["config.json"] = config["size_bytes"]
        packed_int4 = await is_packed_int4(sizes, reader.read)
        counts, shapes = await safetensors_parameters(
            path, tensors, data_start, packed_int4, reader.read
        )
        total = sum(counts.values())
        for name, tensor in tensors.items():
            tensor["logical_parameters"] = counts[name]
            if name in shapes:
                tensor["logical_shape"] = shapes[name]
    except (
        UnknownSize,
        httpx.HTTPError,
        ClientError,
        BotoCoreError,
        OSError,
        xet.StorageUnavailable,
    ):
        # The header was already validated and can still be displayed.
        pass
    return {
        "size": sizes[path],
        "metadata": metadata,
        "tensors": tensors,
        "logical_parameters": total,
    }
