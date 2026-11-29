"""在独立真实存储实例中比较转存、Git LFS 引用和 Xet 引用复制。"""

from __future__ import annotations

import hashlib
import json
import random
import statistics
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

import boto3
import httpx
import pyarrow as pa
import pyarrow.parquet as pq
import typer
from huggingface_hub import HfApi, constants
from huggingface_hub.utils import get_session

WORKLOADS = [(64, 1), (1024, 1), (1024, 32)]
METHODS = ("download_upload", "lfs_reference", "xet_reference")
XET_METRICS = (
    "shardline_xet_xorb_upload_bytes_total",
    "shardline_xet_xorb_downloads_total",
    "shardline_xorbs_bytes_total",
)


@contextmanager
def use_xet(enabled):
    previous = constants.HF_HUB_DISABLE_XET
    constants.HF_HUB_DISABLE_XET = not enabled
    try:
        yield
    finally:
        constants.HF_HUB_DISABLE_XET = previous


@contextmanager
def observe_lfs_uploads():
    uploaded = []

    def inspect(request):
        if request.method == "PUT" and "/lfs/" in request.url.path:
            length = request.headers.get("Content-Length")
            uploaded.append(int(length) if length is not None else None)

    hooks = get_session().event_hooks["request"]
    hooks.append(inspect)
    try:
        yield uploaded
    finally:
        hooks.remove(inspect)


def make_dataset(folder, mib, count):
    folder.mkdir()
    (folder / "README.md").write_bytes(b"# Synthetic benchmark dataset\n")
    schema = pa.schema([("sample", pa.binary())])
    generator = random.Random(452 + count + mib)
    for index in range(count):
        with pq.ParquetWriter(
            folder / f"data-{index:05d}.parquet",
            schema,
            compression=None,
            use_dictionary=False,
            write_statistics=False,
        ) as writer:
            remaining = mib // count
            while remaining:
                batch = min(8, remaining)
                writer.write_batch(
                    pa.record_batch(
                        [
                            pa.array(
                                [generator.randbytes(2**20) for _ in range(batch)],
                                type=pa.binary(),
                            )
                        ],
                        schema=schema,
                    )
                )
                remaining -= batch
    return {
        item.name: (item.stat().st_size, sha256(item))
        for item in sorted(folder.iterdir())
    }


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as data:
        while block := data.read(2**20):
            digest.update(block)
    return digest.hexdigest()


def transfer(client, repo, files, folder=None):
    total = 0
    for name, (size, expected) in files.items():
        digest = hashlib.sha256()
        received = 0
        with client.stream("GET", f"/datasets/{repo}/resolve/main/{name}") as response:
            response.raise_for_status()
            with (
                (folder / name).open("wb") if folder else open("/dev/null", "wb")
            ) as output:
                for block in response.iter_bytes(2**20):
                    digest.update(block)
                    output.write(block)
                    received += len(block)
        assert received == size and digest.hexdigest() == expected, name
        total += received
    return total


def metrics(client, cas):
    raw = (
        client.get(cas + "/metrics", headers={"Authorization": ""})
        .raise_for_status()
        .text
    )
    result = {}
    for line in raw.splitlines():
        name, _, value = line.partition(" ")
        if name in XET_METRICS:
            result[name] = int(float(value))
    assert set(result) == set(XET_METRICS), result.keys()
    return result


def object_size(s3, bucket, prefix=""):
    return sum(
        item["Size"]
        for page in s3.get_paginator("list_objects_v2").paginate(
            Bucket=bucket, Prefix=prefix
        )
        for item in page.get("Contents", [])
    )


def check_ready(client, target, files, native):
    for name, (size, digest) in files.items():
        response = client.head(
            f"/datasets/{target}/resolve/main/{name}", follow_redirects=False
        ).raise_for_status()
        linked_size = response.headers.get(
            "X-Linked-Size", response.headers.get("Content-Length")
        )
        assert int(linked_size) == size, name
        if name.endswith(".parquet"):
            assert response.headers["X-Linked-Etag"] == digest, name
            assert bool(response.headers.get("X-Xet-Hash")) == native, name


def run_workload(api, client, cas, s3, bucket, root, mib, count, repeats, record):
    folder = root / f"data-{mib}-{count}"
    files = make_dataset(folder, mib, count)
    nonce = uuid4().hex[:10]
    owner = api.whoami()["name"]
    sources = {mode: f"{owner}/bench-{nonce}-{mode}" for mode in ("lfs", "xet")}
    targets = []
    try:
        for mode, repository in sources.items():
            api.create_repo(repository, repo_type="dataset", private=True)
            with use_xet(mode == "xet"):
                api.upload_folder(
                    repo_id=repository, repo_type="dataset", folder_path=folder
                )
            check_ready(client, repository, files, mode == "xet")
        for iteration in range(repeats + 1):
            shift = iteration % len(METHODS)
            for method in METHODS[shift:] + METHODS[:shift]:
                target = f"{owner}/bench-{nonce}-{method.replace('_', '-')}-{iteration}"
                targets.append(target)
                source = sources["xet" if method == "xet_reference" else "lfs"]
                before = metrics(client, cas)
                before_object_bytes = object_size(s3, bucket) + object_size(
                    s3, "khub-xet"
                )
                before_large_bytes = object_size(s3, bucket, "lfs/") + object_size(
                    s3, "khub-xet", "xorbs/"
                )
                downloaded = 0
                uploaded = []
                started = time.monotonic()
                if method == "download_upload":
                    with tempfile.TemporaryDirectory(dir=root) as directory:
                        downloaded = transfer(client, source, files, Path(directory))
                        api.create_repo(target, repo_type="dataset", private=True)
                        with use_xet(False), observe_lfs_uploads() as uploaded:
                            api.upload_folder(
                                repo_id=target,
                                repo_type="dataset",
                                folder_path=directory,
                            )
                else:
                    api.duplicate_repo(
                        source, to_id=target, repo_type="dataset", private=True
                    )
                published = time.monotonic()
                check_ready(client, target, files, method == "xet_reference")
                ready = time.monotonic()
                after = metrics(client, cas)
                lfs_xorb_bytes = (
                    object_size(s3, bucket, "lfs/")
                    + object_size(s3, "khub-xet", "xorbs/")
                    - before_large_bytes
                )
                value = {
                    "mib": mib,
                    "file_count": count,
                    "logical_bytes": sum(size for size, _ in files.values()),
                    "method": method,
                    "iteration": iteration,
                    "copy_seconds": published - started,
                    "readable_seconds": ready - started,
                    "client_download_bytes": downloaded,
                    "client_lfs_upload_bytes": (
                        None if None in uploaded else sum(uploaded)
                    ),
                    "xorb_upload_bytes": after[XET_METRICS[0]] - before[XET_METRICS[0]],
                    "xorb_download_bytes": after[XET_METRICS[1]]
                    - before[XET_METRICS[1]],
                    "new_large_object_bytes": lfs_xorb_bytes,
                    "new_total_object_bytes": object_size(s3, bucket)
                    + object_size(s3, "khub-xet")
                    - before_object_bytes,
                }
                if method == "xet_reference":
                    assert (
                        lfs_xorb_bytes
                        == value["xorb_upload_bytes"]
                        == value["xorb_download_bytes"]
                        == 0
                    ), value
                if iteration == 0:
                    # Check every byte once per workload and method, outside timed runs.
                    transfer(client, target, files)
                record(value)
                api.delete_repo(target, repo_type="dataset")
                targets.remove(target)
    finally:
        for repository in targets + list(sources.values()):
            api.delete_repo(repository, repo_type="dataset", missing_ok=True)


def main(
    instance: Path = typer.Argument(..., exists=True, file_okay=False),
    output: Path = typer.Option(..., help="写入逐次测量的 JSONL 文件"),
    repeats: int = typer.Option(5, min=1),
):
    config = json.loads((instance / "instance.json").read_text())
    settings = json.loads((instance / "server-env.json").read_text())
    actor = json.loads((instance / "actors.json").read_text())["verify-admin"]
    endpoint, cas = config["endpoint"], config["cas"]
    assert endpoint.startswith("http://127.0.0.1:") and cas.startswith(
        "http://127.0.0.1:"
    )
    api = HfApi(endpoint=endpoint, token=actor["token"])
    s3 = boto3.client(
        "s3",
        endpoint_url=settings["KOHAKU_HUB_S3_ENDPOINT"],
        aws_access_key_id=settings["KOHAKU_HUB_S3_ACCESS_KEY"],
        aws_secret_access_key=settings["KOHAKU_HUB_S3_SECRET_KEY"],
        region_name="us-east-1",
    )
    with (
        httpx.Client(
            base_url=endpoint,
            follow_redirects=True,
            timeout=180,
            trust_env=False,
            headers={"Authorization": f"Bearer {actor['token']}"},
        ) as client,
        tempfile.TemporaryDirectory(prefix="khub-copy-benchmark-") as root,
        output.open("x") as result_file,
    ):
        values = []

        def record(value):
            values.append(value)
            print(json.dumps(value), file=result_file, flush=True)
            typer.echo(
                f"{value['mib']} MiB/{value['file_count']} {value['method']} "
                f"#{value['iteration']} {value['readable_seconds']:.3f}s"
            )

        for mib, count in WORKLOADS:
            run_workload(
                api,
                client,
                cas,
                s3,
                settings["KOHAKU_HUB_S3_BUCKET"],
                Path(root),
                mib,
                count,
                repeats,
                record,
            )
            for method in METHODS:
                times = [
                    v["readable_seconds"]
                    for v in values
                    if v["mib"] == mib
                    and v["file_count"] == count
                    and v["method"] == method
                    and v["iteration"]
                ]
                typer.echo(
                    f"{mib} MiB/{count} {method} median {statistics.median(times):.3f}s [{min(times):.3f}, {max(times):.3f}]"
                )


if __name__ == "__main__":
    typer.run(main)
