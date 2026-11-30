"""Resolve current dataset names and retain old read addresses after a rename."""

import re
from urllib.parse import quote

from kohakuhub.db import DatasetAddress, Repository


def storage_name(full_id):
    row = DatasetAddress.get_or_none(DatasetAddress.full_id == full_id)
    return row.storage_repo if row else None


def record_move(repository, previous, current, physical):
    for name in (previous, current):
        row, _ = DatasetAddress.get_or_create(
            full_id=name, defaults={"repository": repository, "storage_repo": physical}
        )
        if row.repository_id != repository.id or row.storage_repo != physical:
            raise ValueError("数据集名称已被其他仓库使用")


def resolve_read_path(scope, api_prefix):
    method = scope.get("method")
    if method not in {"GET", "HEAD", "POST"}:
        return
    api_prefix = api_prefix.rstrip("/")
    prefix = re.escape(api_prefix)
    match = re.match(
        rf"^((?:{prefix}/(?:datasets|dataset-viewer|resolve-cache/datasets)|/datasets)/)"
        r"([^/]+/[^/]+)(/.*)?$",
        scope["path"],
    )
    if not match:
        return
    root, repo_id, suffix = match.groups()
    suffix = suffix or ""
    operation = suffix.removeprefix("/").partition("/")[0]
    repo_api = root == f"{api_prefix}/datasets/"
    if repo_api and operation == "xet-write-token":
        return
    if method == "POST" and not (
        root == f"{api_prefix}/dataset-viewer/"
        or (repo_api and operation == "paths-info")
    ):
        return
    address = (
        DatasetAddress.select(DatasetAddress, Repository)
        .join(Repository)
        .where(DatasetAddress.full_id == repo_id)
        .first()
    )
    if address and address.repository.full_id != repo_id:
        path = root + address.repository.full_id + suffix
        scope.setdefault("state", {})["original_dataset_id"] = repo_id
        scope.update(path=path, raw_path=quote(path, safe="/").encode("ascii"))
