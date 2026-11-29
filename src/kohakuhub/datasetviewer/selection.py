"""从仓库说明解析数据集子集、划分及其可预览文件。"""

import re
from collections import defaultdict
from pathlib import PurePosixPath

from kohakuhub.domain.discovery import UnknownSize, dataset_path_matcher

SPLIT_PREFIX = re.compile(r"^(train|test|validation|valid|dev)(?:[_.-]|$)")
SPLIT_NAMES = {"train", "test", "validation", "valid", "dev"}


def inferred_split(path):
    parts = PurePosixPath(path.lower()).parts
    match = SPLIT_PREFIX.match(parts[-1])
    return (
        match[1]
        if match
        else next((part for part in reversed(parts[:-1]) if part in SPLIT_NAMES), None)
    )


def config_splits(config, paths, *, allow_implicit):
    data_dir = config.get("data_dir", ".")
    data_files = config.get("data_files")
    if data_files is None:
        if data_dir == "." and not allow_implicit:
            return []
        data_files = "**"
    if isinstance(data_files, dict) and "path" not in data_files:
        data_files = [
            {"split": split, "path": patterns} for split, patterns in data_files.items()
        ]
    entries = data_files if isinstance(data_files, list) else [data_files]
    groups = defaultdict(set)
    for entry in entries:
        split = entry.get("split") if isinstance(entry, dict) else None
        if split is not None and (
            not isinstance(split, str) or not 0 < len(split) <= 128
        ):
            continue
        patterns = entry.get("path") if isinstance(entry, dict) else entry
        for pattern in patterns if isinstance(patterns, list) else [patterns]:
            try:
                matcher = dataset_path_matcher(data_dir, pattern)
            except (UnknownSize, ValueError, re.error):
                continue
            for path in paths:
                if matcher.fullmatch(path):
                    groups[split or inferred_split(path)].add(path)
    return split_options(groups)


def split_options(groups):
    return [
        {"name": name, "files": sorted(files)}
        for name, files in sorted(groups.items(), key=lambda item: item[0] != "train")
    ]


def preview_subsets(card, files):
    paths = [file["path"] for file in files if file["format"] != "tar"]
    configs = card.get("configs")
    if configs is not None:
        if not isinstance(configs, list):
            return []
        result = {}
        for config in configs:
            if not isinstance(config, dict):
                continue
            name = config.get("config_name")
            if not isinstance(name, str) or not 0 < len(name.strip()) <= 128:
                continue
            splits = config_splits(config, paths, allow_implicit=len(configs) == 1)
            if splits:
                result[name] = (config.get("default") is True, {"name": name, "splits": splits})
        return [
            subset
            for _, subset in sorted(
                result.values(),
                key=lambda item: (not item[0], item[1]["name"] != "default"),
            )
        ]

    groups = defaultdict(set)
    for path in paths:
        split = inferred_split(path)
        if split is None:
            return []
        groups[split].add(path)
    return [{"name": "default", "splits": split_options(groups)}] if groups else []
