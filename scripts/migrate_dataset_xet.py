"""Back up one dataset revision and publish the same files through Xet."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from uuid import uuid4

from huggingface_hub import (
    CommitOperationAdd,
    HfApi,
    RepoFile,
    get_hf_file_metadata,
    hf_hub_url,
)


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


def verify_snapshot(api: HfApi, repo: str, revision: str, records: list[dict]) -> None:
    expected = {record["path"]: record["size"] for record in records}
    if dataset_files(api, repo, revision) != expected:
        raise ValueError(f"Unexpected paths or file sizes at {revision}")
    with TemporaryDirectory(prefix="khub-xet-migrate-") as directory:
        for record in records:
            name = record["path"]
            if record["size"]:
                metadata = get_hf_file_metadata(
                    hf_hub_url(
                        repo,
                        name,
                        repo_type="dataset",
                        revision=revision,
                        endpoint=api.endpoint,
                    ),
                    token=api.token,
                    endpoint=api.endpoint,
                )
                if metadata.xet_file_data is None:
                    raise ValueError(f"Native Xet metadata missing: {name}")
            local = api.hf_hub_download(
                repo,
                name,
                repo_type="dataset",
                revision=revision,
                local_dir=directory,
                force_download=True,
            )
            check_file(Path(local), record)


def migrate(api: HfApi, repo: str, source: Path):
    manifest = json.loads((source / "manifest.json").read_text())
    if manifest["endpoint"].rstrip("/") != api.endpoint or manifest["repo"] != repo:
        raise ValueError("The backup belongs to a different endpoint or dataset")
    revision, records = manifest["revision"], manifest["files"]
    if api.repo_info(repo, repo_type="dataset", revision="main").sha != revision:
        raise ValueError("Main changed since backup")
    current_files = dataset_files(api, repo, revision)
    if current_files != {record["path"]: record["size"] for record in records}:
        raise ValueError("The backup does not cover the current dataset tree")
    for record in records:
        check_file(file_path(source / "files", record["path"]), record)

    def publish(branch):
        return api.create_commit(
            repo,
            [
                CommitOperationAdd(
                    path_in_repo=record["path"],
                    path_or_fileobj=file_path(source / "files", record["path"]),
                )
                for record in records
            ],
            repo_type="dataset",
            revision=branch,
            parent_commit=revision,
            commit_message="将当前数据集文件迁移到 Xet",
        ).oid

    staging = f"xet-migrate-{revision[:12]}-{uuid4().hex[:8]}"
    api.create_branch(repo, branch=staging, repo_type="dataset", revision=revision)
    try:
        verify_snapshot(api, repo, publish(staging), records)
        published = publish("main")
        print(f"main: {revision} -> {published}", flush=True)
        verify_snapshot(api, repo, published, records)
    finally:
        api.delete_branch(repo, branch=staging, repo_type="dataset")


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
    api = HfApi(
        endpoint=args.endpoint.rstrip("/"),
        token=token,
        headers=(
            {"X-Kohaku-Xet-Migration": "1"} if args.operation == "migrate" else None
        ),
    )
    if args.operation == "backup":
        backup(api, args.repo, args.directory, args.expected_revision)
    else:
        migrate(api, args.repo, args.directory)


if __name__ == "__main__":
    main()
