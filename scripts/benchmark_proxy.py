"""隔离 FastAPI 大文件端点与代理对照测试。客户端仅依赖 Python 标准库和 curl。"""

import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

MIB = 1024**2
BLOCK = bytes(range(256)) * 1024
ROUTE = "/api/__benchmark__/stream"


def serve(host, port, size, hub_stack):
    import uvicorn
    from fastapi import FastAPI, Request
    from fastapi.responses import StreamingResponse

    app = FastAPI(openapi_url=None)

    @app.get(ROUTE)
    async def download():
        async def chunks():
            for _ in range(size // len(BLOCK)):
                yield BLOCK

        return StreamingResponse(
            chunks(),
            media_type="application/octet-stream",
            headers={"Content-Length": str(size)},
        )

    @app.put(ROUTE)
    async def upload(request: Request, verify: bool = False):
        digest = hashlib.sha256() if verify else None
        count = 0
        async for chunk in request.stream():
            count += len(chunk)
            if digest is not None:
                digest.update(chunk)
        return {"bytes": count, "sha256": digest.hexdigest() if digest else None}

    if hub_stack:
        from kohakuhub.main import app as hub

        hub.router.routes[0:0] = app.routes
        app = hub
    uvicorn.run(app, host=host, port=port, access_log=False, lifespan="off")


def transfer(url, method, payload, dest, size, verify=False):
    args = [
        "curl",
        "--noproxy",
        "*",
        "--fail",
        "--silent",
        "--show-error",
        "--connect-timeout",
        "10",
        "--max-time",
        "300",
        "--output",
        str(dest),
        "--write-out",
        "%{http_code} %{time_starttransfer} %{time_total} %{size_download} %{size_upload}",
    ]
    if method == "PUT":
        args += [
            "--upload-file",
            str(payload),
            "-H",
            "Content-Type: application/octet-stream",
            "-H",
            "Expect:",
        ]
    result = subprocess.run(
        args + [url + ROUTE + ("?verify=true" if verify else "")],
        check=True,
        capture_output=True,
        text=True,
    )
    status, first, total, downloaded, uploaded = result.stdout.split()
    if status != "200" or int(downloaded if method == "GET" else uploaded) != size:
        raise ValueError(f"Unexpected {method} transfer size or status")
    if method == "PUT" and json.loads(dest.read_text())["bytes"] != size:
        raise ValueError("Origin received an incomplete upload")
    return {
        "seconds": float(total),
        "first_byte_s": float(first),
        "MB_s": size / 1e6 / float(total),
    }


def cpu_seconds(pids):
    import psutil

    usage = [psutil.Process(pid).cpu_times() for pid in pids]
    return sum(t.user + t.system for t in usage)


def measure(args, size):
    targets = {}
    for item in args.target:
        label, url = item.split("=", 1)
        if label in targets or urlsplit(url).scheme not in {"http", "https"}:
            raise ValueError("Use distinct NAME=http(s)://origin targets")
        targets[label] = url.rstrip("/")
    pids = {}
    for item in args.cpu:
        label, values = item.split("=", 1)
        if label not in targets:
            raise ValueError("Unknown CPU target")
        pids[label] = [int(v) for v in values.split(",")]

    records = []
    with tempfile.TemporaryDirectory(prefix="kh-proxy-bench-") as temp:
        payload, body = Path(temp) / "upload.bin", Path(temp) / "response"
        digest = hashlib.sha256()
        with payload.open("wb") as f:
            for _ in range(size // len(BLOCK)):
                f.write(BLOCK)
                digest.update(BLOCK)
        for label, url in targets.items():
            transfer(url, "GET", payload, body, size)
            with body.open("rb") as f:
                actual = hashlib.sha256()
                for chunk in iter(lambda: f.read(MIB), b""):
                    actual.update(chunk)
            transfer(url, "PUT", payload, body, size, verify=True)
            if (
                actual.digest() != digest.digest()
                or json.loads(body.read_text())["sha256"] != digest.hexdigest()
            ):
                raise ValueError(f"Content verification failed for {label}")

        order = list(targets)
        for n in range(args.rounds):
            sequence = order[n % len(order) :] + order[: n % len(order)]
            for method in ("GET", "PUT"):
                for label in sequence if method == "GET" else reversed(sequence):
                    start = cpu_seconds(pids[label]) if label in pids else None
                    row = transfer(
                        targets[label],
                        method,
                        payload,
                        body if method == "PUT" else "/dev/null",
                        size,
                    )
                    if start is not None:
                        row["server_cpu_s"] = cpu_seconds(pids[label]) - start
                    row.update(round=n + 1, method=method, target=label)
                    records.append(row)
                    print(json.dumps(row), flush=True)
    args.output.write_text(
        json.dumps(
            {"file_bytes": size, "sha256": digest.hexdigest(), "transfers": records},
            indent=2,
        )
        + "\n"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mib", type=int, default=1024)
    commands = parser.add_subparsers(dest="command", required=True)
    server = commands.add_parser("serve")
    server.add_argument("--host", default="127.0.0.1")
    server.add_argument("--port", type=int, required=True)
    server.add_argument(
        "--hub-stack",
        action="store_true",
        help="Run through the installed Hub middlewares; use an isolated test config",
    )
    client = commands.add_parser("measure")
    client.add_argument("--target", action="append", required=True, metavar="NAME=URL")
    client.add_argument("--cpu", action="append", default=[], metavar="NAME=PID[,PID]")
    client.add_argument("--rounds", type=int, default=5)
    client.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if args.mib < 1 or getattr(args, "rounds", 1) < 1:
        parser.error("size and round count must be positive")
    if args.command == "serve":
        serve(args.host, args.port, args.mib * MIB, args.hub_stack)
    else:
        measure(args, args.mib * MIB)


if __name__ == "__main__":
    main()
