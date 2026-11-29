"""对运行中的 FastAPI 统一入口进行并发和持续请求验证。

示例：poetry run python scripts/benchmark_web.py --url http://127.0.0.1:48888
只发送 GET 请求，不创建或修改远端数据。
"""

import asyncio
import json
import math
import statistics
import time
from pathlib import Path

import httpx
import typer

app = typer.Typer()


def percentiles(samples):
    ordered = sorted(samples)
    return {
        name: round(ordered[math.ceil(len(ordered) * ratio) - 1], 2)
        for name, ratio in (("p95", 0.95), ("p99", 0.99))
    }


async def benchmark(
    url: str,
    concurrency: int,
    requests: int,
    seconds: float,
    pid: int = 0,
    api_only: bool = False,
    rate: float = 0,
) -> dict:
    async with httpx.AsyncClient(
        base_url=url,
        timeout=30,
        trust_env=False,
        limits=httpx.Limits(max_connections=concurrency),
    ) as client:
        if api_only:
            paths = ["/health", "/api/site-config", "/api/does-not-exist"]
        else:
            html = await client.get("/", headers={"Accept": "text/html"})
            html.raise_for_status()
            import re

            assets = list(
                dict.fromkeys(
                    re.findall(
                        r'(?:src|href)="(/assets/[^\"]+\.(?:js|css))"', html.text
                    )
                )
            )
            if not assets:
                raise RuntimeError("首页未包含生产构建的 JavaScript 资源")
            paths = [
                "/",
                "/admin/users",
                "/health",
                "/api/site-config",
                *assets,
                "/api/does-not-exist",
            ]
        # Warm the paths before comparing retained memory and file descriptors.
        await asyncio.gather(
            *(
                client.get(paths[index % len(paths)], headers={"Accept": "text/html"})
                for index in range(concurrency * 3)
            )
        )

        def process_state():
            if not pid:
                return None
            import psutil

            process = psutil.Process(pid)
            return {
                "rss_bytes": process.memory_info().rss,
                "file_descriptors": process.num_fds(),
                "threads": process.num_threads(),
            }

        before_state = process_state()
        samples: list[float] = []
        by_path = {path: [] for path in paths}
        errors: list[dict] = []
        count = 0
        started = time.perf_counter()
        deadline = started + seconds
        scheduled_count = max(requests, math.ceil(rate * seconds))

        async def worker():
            nonlocal count
            while count < scheduled_count or (
                not rate and time.perf_counter() < deadline
            ):
                index = count
                count += 1
                path = paths[index % len(paths)]
                if rate:
                    # Include queueing after the scheduled arrival in latency.
                    before = started + index / rate
                    await asyncio.sleep(max(0, before - time.perf_counter()))
                else:
                    before = time.perf_counter()
                try:
                    response = await client.get(path, headers={"Accept": "text/html"})
                    expected = 404 if path.startswith("/api/does-not") else 200
                    if response.status_code != expected:
                        errors.append({"path": path, "status": response.status_code})
                    content_type = response.headers.get("content-type", "")
                    if (
                        path in ("/", "/admin/users")
                        and "text/html" not in content_type
                    ):
                        errors.append({"path": path, "content_type": content_type})
                    elif (
                        path in ("/health", "/api/site-config")
                        and "application/json" not in content_type
                    ):
                        errors.append({"path": path, "content_type": content_type})
                    elif path.endswith(".js") and "javascript" not in content_type:
                        errors.append({"path": path, "content_type": content_type})
                    elif path.endswith(".css") and "text/css" not in content_type:
                        errors.append({"path": path, "content_type": content_type})
                except httpx.HTTPError as exc:
                    errors.append({"path": path, "error": str(exc)})
                duration = (time.perf_counter() - before) * 1000
                samples.append(duration)
                by_path[path].append(duration)

        await asyncio.gather(*(worker() for _ in range(concurrency)))
        elapsed = time.perf_counter() - started
        return {
            "url": url,
            "concurrency": concurrency,
            "offered_requests_per_second": rate or None,
            "requests": len(samples),
            "elapsed_seconds": round(elapsed, 3),
            "requests_per_second": round(len(samples) / elapsed, 2),
            "latency_ms": {
                "median": round(statistics.median(samples), 2),
                **percentiles(samples),
                "max": round(max(samples), 2),
            },
            "errors": len(errors),
            "error_examples": errors[:10],
            "process_before": before_state,
            "process_after": process_state(),
            "paths": paths,
            "latency_ms_by_path": {
                path: percentiles(values) for path, values in by_path.items() if values
            },
        }


@app.command()
def main(
    url: str = typer.Option("http://127.0.0.1:48888", help="测试实例地址"),
    concurrency: int = typer.Option(16, min=1, max=256),
    requests: int = typer.Option(1000, min=1),
    seconds: float = typer.Option(30, min=0),
    output: Path = typer.Option(Path("/tmp/kohaku-web-benchmark.json")),
    api_only: bool = typer.Option(False, help="仅测试 API，支持直接连接后端"),
    pid: int = typer.Option(0, min=0, help="可选：服务 PID，用于记录内存和文件描述符"),
    rate: float = typer.Option(0, min=0, help="每秒计划到达数，默认以给定并发持续请求"),
):
    result = asyncio.run(
        benchmark(url, concurrency, requests, seconds, pid, api_only, rate)
    )
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    typer.echo(json.dumps(result, ensure_ascii=False, indent=2))
    if result["errors"]:
        raise typer.Exit(1)


if __name__ == "__main__":
    app()
