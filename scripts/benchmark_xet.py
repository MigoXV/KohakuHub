"""Measure an isolated LFS or Xet instance, including an eight-hour Xet soak."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import statistics
import subprocess
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, wait
from contextlib import nullcontext
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore, Event, Lock
from urllib.parse import urlparse
from uuid import uuid4

import httpx
import psutil

MIB = 1024 * 1024
SOAK_SECONDS = 8 * 60 * 60


def fixture(path: Path, size: int, seed: int) -> str:
    random_bytes = random.Random(seed)
    digest = hashlib.sha256()
    with path.open("wb") as output:
        for offset in range(0, size, MIB):
            chunk = random_bytes.randbytes(min(MIB, size - offset))
            output.write(chunk)
            digest.update(chunk)
    return digest.hexdigest()


def revise_fixture(path: Path, size: int, percent: int, seed: int) -> str:
    changed = size * percent // 100
    random_bytes = random.Random(seed)
    with path.open("r+b") as file:
        file.seek((size - changed) // 2)
        for offset in range(0, changed, MIB):
            file.write(random_bytes.randbytes(min(MIB, changed - offset)))
        file.seek(0)
        digest = hashlib.sha256()
        while chunk := file.read(MIB):
            digest.update(chunk)
    return digest.hexdigest()


def verify(path: Path, expected: str) -> None:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        while chunk := file.read(MIB):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError("SHA-256 mismatch")


class Samples:
    def __init__(self, log):
        self.log = log
        self.lock = Lock()
        self.timings: dict[str, list[float]] = {}
        self.errors: Counter = Counter()
        self.bytes: Counter = Counter()
        self.counts: Counter = Counter()

    def timing(self, kind, started, size, error=None):
        with self.lock:
            elapsed = time.monotonic() - started
            self.log.write(
                json.dumps(
                    {
                        "at": time.time(),
                        "type": "operation",
                        "kind": kind,
                        "seconds": elapsed,
                        "bytes": size,
                        "error": error,
                    }
                )
                + "\n"
            )
            self.log.flush()
            if error:
                self.errors[kind] += 1
            else:
                self.counts[kind] += 1
                self.bytes[kind] += size
                self.timings.setdefault(kind, []).append(elapsed)

    def event(self, value):
        with self.lock:
            self.log.write(json.dumps({"at": time.time(), **value}) + "\n")
            self.log.flush()

    def report(self, elapsed):
        with self.lock:
            return {
                kind: {
                    "success": self.counts[kind],
                    "errors": self.errors[kind],
                    "MiB_per_second": self.bytes[kind] / max(0.001, elapsed) / MIB,
                    "p95_seconds": percentile(self.timings.get(kind, []), 0.95),
                }
                for kind in sorted(self.counts.keys() | self.errors.keys())
            }


def percentile(values, fraction):
    if not values:
        return None
    return sorted(values)[min(len(values) - 1, int(len(values) * fraction))]


def failure(error):
    result = {"type": type(error).__name__}
    if (response := getattr(error, "response", None)) is not None:
        result["status"] = response.status_code
        if response.request.url.path.endswith("/commit/main"):
            try:
                body = response.json()
                if isinstance(body, dict):
                    result["detail"] = body.get("detail", body.get("error"))
            except ValueError:
                pass
    return result


def measured(samples, kind, size, operation, *, retry=False):
    started = time.monotonic()
    try:
        operation()
    except Exception as error:
        samples.timing(kind, started, 0, failure(error))
        if (
            not retry
            or isinstance(error, ValueError)
            and str(error) == "SHA-256 mismatch"
        ):
            raise
        return False
    samples.timing(kind, started, size)
    return True


def read_proc(instance):
    process = psutil.Process(instance["pid"])
    workers = [process, *process.children(recursive=True)]
    stats = {"rss": 0, "uss": 0, "fds": 0, "cpu_seconds": 0.0, "workers": len(workers)}
    for worker in workers:
        try:
            memory = worker.memory_full_info()
            cpu = worker.cpu_times()
            stats["rss"] += memory.rss
            stats["uss"] += memory.uss
            stats["fds"] += worker.num_fds()
            stats["cpu_seconds"] += cpu.user + cpu.system
        except psutil.NoSuchProcess:
            continue
    return stats


CONTAINER_PROBE = """
while read -r key value rest; do
    case "$key" in VmRSS:|VmHWM:|RssAnon:|Threads:) printf '%s %s\\n' "$key" "$value";; esac
done </proc/1/status
for item in memory.current memory.peak memory.events cpu.stat; do
    if test -r /sys/fs/cgroup/$item; then
        while read -r value; do printf '%s %s\\n' "$item" "$value"; done </sys/fs/cgroup/$item
    fi
done
if test -r /proc/1/fd; then printf 'fds %s\\n' "$(ls /proc/1/fd | wc -l)"; fi
while read -r iface rx _0 _1 _2 _3 _4 _5 _6 tx rest; do
    if test "$iface" = eth0:; then printf 'rx %s\\ntx %s\\n' "$rx" "$tx"; fi
done </proc/1/net/dev
"""


def services(instance):
    result = {"hub": read_proc(instance)}
    for name in instance["containers"]:
        role = name.rsplit("-", 1)[-1]
        output = subprocess.run(
            ["docker", "exec", name, "sh", "-c", CONTAINER_PROBE],
            capture_output=True,
            text=True,
            timeout=4,
        )
        if output.returncode:
            result[role] = {"probe_error": output.returncode}
            continue
        values = {}
        for line in output.stdout.splitlines():
            words = line.split()
            if len(words) in (2, 3) and words[-1].isdecimal():
                values[".".join(words[:-1]).rstrip(":")] = int(words[-1])
        result[role] = values
    if cas_pid := instance.get("cas_pid"):
        process = psutil.Process(cas_pid)
        cpu = process.cpu_times()
        values = {"fds": process.num_fds(), "cpu_seconds": cpu.user + cpu.system}
        for line in Path(f"/proc/{cas_pid}/status").read_text().splitlines():
            key, _, value = line.partition(":")
            if key in {"VmRSS", "VmHWM", "RssAnon", "Threads"}:
                values[key] = int(value.split()[0])
        result["cas"] = values
    return result


def leak_summary(history, warmup_seconds):
    findings = {}
    for component, field, multiplier in (("hub", "uss", 1), ("cas", "RssAnon", 1024)):
        points = [
            (t / 3600, probe[component][field] * multiplier / MIB)
            for t, probe in history
            if t >= warmup_seconds and field in probe.get(component, {})
        ]
        if len(points) < 3:
            findings[component] = {"status": "insufficient_samples"}
            continue
        start = statistics.median(y for _, y in points[: max(1, len(points) // 10)])
        end = statistics.median(y for _, y in points[-max(1, len(points) // 10) :])
        trend = statistics.linear_regression(*zip(*points))
        findings[component] = {
            "start_MiB": start,
            "end_MiB": end,
            "delta_MiB": end - start,
            "slope_MiB_per_hour": trend.slope,
            "status": (
                "investigate"
                if trend.slope > 8 and end - start > 64
                else "no_sustained_growth_detected"
            ),
        }
    return findings


def sweep(
    api,
    owner,
    instance,
    root,
    output,
    *,
    size,
    repeats,
    levels,
    seed,
    split_upload,
    upload_only,
    preupload_limit,
    revision_percent,
):
    from huggingface_hub import CommitOperationAdd

    results = []
    unique = uuid4().hex[:10]
    slots = BoundedSemaphore(preupload_limit) if preupload_limit else nullcontext()
    for count in levels:
        for repeat in range(repeats):
            with ThreadPoolExecutor(max_workers=count) as pool:

                def prepare(item):
                    lane, repo, source = item
                    fixture_seed = seed + 100000 * count + 1000 * repeat + lane
                    expected = fixture(source, size, fixture_seed)
                    api.create_repo(repo, repo_type="dataset", private=True)
                    if revision_percent:
                        api.upload_file(
                            path_or_fileobj=source,
                            path_in_repo="data.safetensors",
                            repo_id=repo,
                            repo_type="dataset",
                            commit_message="Benchmark initial revision",
                        )
                        expected = revise_fixture(
                            source, size, revision_percent, fixture_seed ^ 0xA66E9CB3
                        )
                    return repo, source, expected

                fixtures = [
                    (
                        lane,
                        f"{owner}/sweep-{unique}-{count}-{repeat}-{lane}",
                        root / f"sweep-{lane}.safetensors",
                    )
                    for lane in range(count)
                ]
                try:
                    preparations = [pool.submit(prepare, item) for item in fixtures]
                    wait(preparations)
                    files = [future.result() for future in preparations]
                    for phase in (
                        ("upload",) if upload_only else ("upload", "download")
                    ):

                        def transfer(item):
                            repo, source, expected = item
                            t0 = time.monotonic()
                            error = None
                            stages = {}
                            try:
                                if phase == "upload" and split_upload:
                                    operation = CommitOperationAdd(
                                        "data.safetensors", source
                                    )
                                    queued = time.monotonic()
                                    with slots:
                                        admitted = time.monotonic()
                                        api.preupload_lfs_files(
                                            repo, [operation], repo_type="dataset"
                                        )
                                    uploaded = time.monotonic()
                                    stages["preupload_wait"] = admitted - queued
                                    stages["preupload"] = uploaded - admitted
                                    api.create_commit(
                                        repo,
                                        [operation],
                                        repo_type="dataset",
                                        commit_message="Benchmark Xet upload",
                                    )
                                    stages["commit"] = time.monotonic() - uploaded
                                elif phase == "upload":
                                    api.upload_file(
                                        path_or_fileobj=source,
                                        path_in_repo="data.safetensors",
                                        repo_id=repo,
                                        repo_type="dataset",
                                    )
                                else:
                                    downloaded = api.hf_hub_download(
                                        repo,
                                        "data.safetensors",
                                        repo_type="dataset",
                                        force_download=True,
                                        local_dir=root / repo,
                                    )
                                    verify(Path(downloaded), expected)
                                    Path(downloaded).unlink()
                            except Exception as exc:
                                error = failure(exc)
                            return time.monotonic() - t0, error, stages

                        before = services(instance)
                        start = time.monotonic()
                        transfers = list(pool.map(transfer, files))
                        elapsed = time.monotonic() - start
                        after = services(instance)
                        failures = [error for _, error, _ in transfers if error]
                        completed = count - len(failures)
                        result = {
                            "phase": phase,
                            "concurrency": count,
                            "repeat": repeat + 1,
                            "elapsed_seconds": elapsed,
                            "errors": failures,
                            "revision_percent": revision_percent,
                            "MiB_per_second": completed * size / elapsed / MIB,
                            "p95_seconds": percentile(
                                [d for d, e, _ in transfers if not e], 0.95
                            ),
                            "services_before": before,
                            "services_after": after,
                        }
                        if phase == "upload" and split_upload:
                            stage_values = {
                                name: [
                                    values[name]
                                    for _, error, values in transfers
                                    if not error
                                ]
                                for name in ("preupload_wait", "preupload", "commit")
                            }
                            result["stages"] = {
                                name: {
                                    "median_seconds": statistics.median(values),
                                    "p95_seconds": percentile(values, 0.95),
                                }
                                for name, values in stage_values.items()
                                if values
                            }
                        results.append(result)
                        (output / "sweep.json").write_text(
                            json.dumps(results, indent=2)
                        )
                        print(json.dumps(result), flush=True)
                finally:
                    for _, repo, source in fixtures:
                        api.delete_repo(repo, repo_type="dataset", missing_ok=True)
                        source.unlink(missing_ok=True)


def soak(
    api,
    owner,
    instance,
    output,
    root,
    *,
    duration,
    concurrency,
    size,
    sample_interval,
    idle_seconds,
    warmup_seconds,
):
    tag = uuid4().hex[:10]
    history = []
    stop = Event()
    fixtures = []
    for lane in range(concurrency):
        bucket = f"{owner}/soak-{tag}-{lane}"
        api.create_bucket(bucket, private=True)
        resources = []
        for version in range(4):
            path = root / f"{lane}-{version}.bin"
            resources.append((path, fixture(path, size, 100 * lane + version)))
        repo = f"{owner}/soak-repo-{tag}-{lane}"
        api.create_repo(repo, repo_type="dataset", private=True)
        fixtures.append((bucket, repo, resources))

    with (output / "soak.jsonl").open("x") as log:
        samples = Samples(log)
        samples.event(
            {
                "type": "config",
                "seconds": duration,
                "workers": concurrency,
                "bytes_per_file": size,
                "warmup_seconds": warmup_seconds,
                "instance": instance["endpoint"],
            }
        )

        def worker(item):
            bucket, repo, files = item
            destination = root / bucket / "result.bin"
            destination.parent.mkdir(parents=True)
            count, repo_update = 0, 0.0
            with httpx.Client(
                timeout=15, headers={"Authorization": f"Bearer {api.token}"}
            ) as http:
                while not stop.is_set():
                    source, checksum = files[count % len(files)]
                    count += 1
                    if measured(
                        samples,
                        "bucket_upload",
                        size,
                        lambda: api.batch_bucket_files(
                            bucket, add=[(source, "data.bin")]
                        ),
                        retry=True,
                    ):

                        def download():
                            metadata = api.get_bucket_file_metadata(bucket, "data.bin")
                            assert metadata.size == size
                            api.download_bucket_files(
                                bucket, files=[("data.bin", destination)]
                            )
                            verify(destination, checksum)
                            destination.unlink()

                        measured(samples, "bucket_download", size, download, retry=True)

                        def raw_read():
                            response = http.get(
                                f"{api.endpoint}/buckets/{bucket}/resolve/data.bin",
                                headers={"Range": "bytes=0-65535"},
                            )
                            response.raise_for_status()
                            with source.open("rb") as expected:
                                if (
                                    response.status_code != 206
                                    or response.content != expected.read(65536)
                                ):
                                    raise ValueError("SHA-256 mismatch")

                        measured(
                            samples,
                            "bucket_http_range",
                            min(size, 65536),
                            raw_read,
                            retry=True,
                        )
                    if time.monotonic() >= repo_update:
                        repo_update = time.monotonic() + 60
                        if measured(
                            samples,
                            "repo_upload",
                            size,
                            lambda: api.upload_file(
                                path_or_fileobj=source,
                                path_in_repo="data.safetensors",
                                repo_id=repo,
                                repo_type="dataset",
                            ),
                            retry=True,
                        ):

                            def repo_read():
                                path = Path(
                                    api.hf_hub_download(
                                        repo,
                                        "data.safetensors",
                                        repo_type="dataset",
                                        force_download=True,
                                        local_dir=destination.parent / "repository",
                                    )
                                )
                                verify(path, checksum)
                                path.unlink()

                            measured(
                                samples, "repo_download", size, repo_read, retry=True
                            )

        started = time.monotonic()
        try:
            with ThreadPoolExecutor(max_workers=concurrency) as pool:
                futures = [pool.submit(worker, entry) for entry in fixtures]
                try:
                    while (elapsed := time.monotonic() - started) < duration:
                        for future in futures:
                            if future.done():
                                future.result()
                        probe = services(instance)
                        history.append((elapsed, probe))
                        samples.event(
                            {"type": "memory", "seconds": elapsed, "services": probe}
                        )
                        (output / "progress.json").write_text(
                            json.dumps(
                                {
                                    "elapsed_seconds": elapsed,
                                    "target_seconds": duration,
                                    "operations": samples.report(elapsed),
                                    "memory": probe,
                                },
                                indent=2,
                            )
                        )
                        stop.wait(min(sample_interval, duration - elapsed))
                finally:
                    stop.set()
                for future in futures:
                    future.result()
            elapsed = time.monotonic() - started
            quiet = services(instance)
            if idle_seconds:
                time.sleep(idle_seconds)
            final_idle = services(instance)
            (output / "soak-summary.json").write_text(
                json.dumps(
                    {
                        "elapsed_seconds": elapsed,
                        "target_seconds": duration,
                        "operations": samples.report(elapsed),
                        "memory_trend": leak_summary(history, warmup_seconds),
                        "services_before_idle": quiet,
                        "services_after_idle": final_idle,
                        "complete": elapsed >= duration,
                    },
                    indent=2,
                )
            )
        finally:
            for bucket, repo, _ in fixtures:
                api.delete_bucket(bucket, missing_ok=True)
                api.delete_repo(repo, repo_type="dataset", missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--instance", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--mode", choices=("lfs-sweep", "xet-sweep", "soak"), required=True
    )
    parser.add_argument("--seconds", type=int, default=SOAK_SECONDS)
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--mib", type=int, default=16)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument(
        "--levels",
        nargs="+",
        type=int,
        default=(1, 4, 8, 16),
        help="Concurrent job counts for the sweep",
    )
    parser.add_argument(
        "--seed", type=int, default=0, help="Offset for generated payloads"
    )
    parser.add_argument(
        "--split-upload",
        action="store_true",
        help="Time preupload and commit separately through the official SDK",
    )
    parser.add_argument(
        "--upload-only",
        action="store_true",
        help="Skip downloads during the sweep",
    )
    parser.add_argument(
        "--preupload-limit",
        type=int,
        default=0,
        help="Cap simultaneous preuploads while leaving commits unconstrained",
    )
    parser.add_argument(
        "--revision-percent",
        type=int,
        choices=range(100),
        metavar="0-99",
        default=0,
        help="Warm a previous version, then measure replacement of this central percentage",
    )
    parser.add_argument("--sample-seconds", type=int, default=30)
    parser.add_argument("--idle-seconds", type=int, default=180)
    parser.add_argument("--warmup-seconds", type=int, default=900)
    args = parser.parse_args()
    if (
        min(args.seconds, args.concurrency, args.mib, args.repeats, args.sample_seconds)
        < 1
        or args.idle_seconds < 0
        or args.warmup_seconds < 0
        or min(args.levels) < 1
        or args.preupload_limit < 0
    ):
        parser.error(
            "durations, repetitions, payload size and concurrency must be positive"
        )
    if args.preupload_limit and not args.split_upload:
        parser.error("--preupload-limit requires --split-upload")
    if args.revision_percent and args.mode == "soak":
        parser.error("--revision-percent requires a sweep")
    instance = json.loads((args.instance / "instance.json").read_text())
    if urlparse(instance["endpoint"]).hostname != "127.0.0.1" or not instance[
        "network"
    ].startswith("khub-verify-"):
        parser.error(
            "an isolated loopback instance from verify_services.py is required"
        )
    if (args.mode != "lfs-sweep") != bool(instance.get("cas")):
        parser.error("the instance and transfer mode do not match")
    args.output.mkdir(parents=True, exist_ok=False)
    with TemporaryDirectory(prefix="khub-xet-load-") as temporary:
        root = Path(temporary)
        os.environ.update(
            HF_HOME=str(root / "hf"),
            HF_TOKEN="",
            HF_HUB_DISABLE_PROGRESS_BARS="1",
            HF_HUB_DISABLE_TELEMETRY="1",
            HF_HUB_DISABLE_XET=str(int(args.mode == "lfs-sweep")),
            HF_XET_CHUNK_CACHE_SIZE_BYTES="0",
        )
        from huggingface_hub import HfApi

        actor = json.loads((args.instance / "actors.json").read_text())["verify-admin"]
        api = HfApi(endpoint=instance["endpoint"], token=actor["token"])
        if args.mode == "soak":
            soak(
                api,
                actor["username"],
                instance,
                args.output,
                root,
                duration=args.seconds,
                concurrency=args.concurrency,
                size=args.mib * MIB,
                sample_interval=args.sample_seconds,
                idle_seconds=args.idle_seconds,
                warmup_seconds=args.warmup_seconds,
            )
        else:
            sweep(
                api,
                actor["username"],
                instance,
                root,
                args.output,
                size=args.mib * MIB,
                repeats=args.repeats,
                levels=args.levels,
                seed=args.seed,
                split_upload=args.split_upload,
                upload_only=args.upload_only,
                preupload_limit=args.preupload_limit,
                revision_percent=args.revision_percent,
            )


if __name__ == "__main__":
    main()
