"""Back up a dataset revision and record file sizes and SHA-256 digests."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath

from huggingface_hub import HfApi, RepoFile


def file_path(root: Path, name: str) -> Path:
    path = PurePosixPath(name)
    if path.is_absolute() or not path.parts or ".." in path.parts:
        raise ValueError(f"Invalid repository path: {name}")
    local = root.joinpath(*path.parts)
    if not local.resolve().is_relative_to(root.resolve()):
        raise ValueError(f"Path escapes the backup directory: {name}")
    return local


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        while chunk := stream.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def check_file(local: Path, record: dict) -> None:
    if local.stat().st_size != record["size"] or sha256(local) != record["sha256"]:
        raise ValueError(f"Checksum or size mismatch: {record['path']}")


def dataset_files(api: HfApi, repo: str, revision: str):
    return {
        entry.path: entry.size
        for entry in api.list_repo_tree(
            repo, revision=revision, repo_type="dataset", recursive=True
        )
        if isinstance(entry, RepoFile)
    }


def backup(api: HfApi, repo: str, destination: Path, expected_revision: str | None):
    revision = api.repo_info(repo, repo_type="dataset", revision="main").sha
    if not revision or expected_revision and revision != expected_revision:
        raise ValueError(f"Unexpected main revision: {revision}")
    destination.mkdir(mode=0o700, parents=True)
    files = destination / "files"
    records = []
    for name, size in sorted(dataset_files(api, repo, revision).items()):
        local = file_path(files, name)
        api.hf_hub_download(
            repo, name, repo_type="dataset", revision=revision, local_dir=files
        )
        record = {"path": name, "size": size, "sha256": sha256(local)}
        check_file(local, record)
        records.append(record)
    manifest = {
        "endpoint": api.endpoint,
        "repo": repo,
        "revision": revision,
        "files": records,
    }
    (destination / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    )
    print(revision, len(records), destination)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("backup", "migrate"))
    parser.add_argument("--endpoint", required=True)
    parser.add_argument("--repo", required=True)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--expected-revision")
    parser.add_argument("--token-file", type=Path)
    args = parser.parse_args()
    token = args.token_file.read_text().strip() if args.token_file else None
    if args.operation == "migrate":
        parser.error(
            "Use the server's Xet LFS migration worker to migrate published objects."
        )
    api = HfApi(endpoint=args.endpoint.rstrip("/"), token=token)
    backup(api, args.repo, args.directory, args.expected_revision)


if __name__ == "__main__":
    main()
