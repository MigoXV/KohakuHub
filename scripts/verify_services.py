"""启动本轮独占的真实存储栈，验证后只删除本轮资源。通过 Poetry 运行。"""

from __future__ import annotations

import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
import typer

ROOT = Path(__file__).resolve().parents[1]


def private_json(path: Path, value: dict) -> None:
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w") as file:
        json.dump(value, file)


def port() -> int:
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def ready(url: str, process=None) -> None:
    for _ in range(160):
        if process is not None and process.poll() is not None:
            raise RuntimeError("服务提前退出，请检查私密运行目录中的日志")
        try:
            if httpx.get(url, timeout=1).is_success:
                return
        except httpx.HTTPError:
            pass
        time.sleep(0.25)
    raise RuntimeError("隔离服务未在规定时间内就绪")


def main(
    backend: str = typer.Option("postgres", help="sqlite 或 postgres"),
    cache: bool = typer.Option(True, help="启用独立 Redis，并验证上游缓存测试"),
    minio_image: str = typer.Option(
        "minio/minio:RELEASE.2024-08-29T01-40-52Z", envvar="KOHAKU_TEST_MINIO_IMAGE"
    ),
    lakefs_image: str = typer.Option(
        "treeverse/lakefs:1.88.0", envvar="KOHAKU_TEST_LAKEFS_IMAGE"
    ),
    keep: bool = typer.Option(False, help="保留本轮服务与私密运行目录，便于手动诊断"),
) -> None:
    if backend not in {"sqlite", "postgres"}:
        raise typer.BadParameter("backend 只能为 sqlite 或 postgres")
    runtime = Path(tempfile.mkdtemp(prefix="khub-verify-"))
    network = "khub-verify-" + secrets.token_hex(6)
    names: list[str] = []
    server = None
    code = 1

    def docker(*args):
        return subprocess.run(
            ["docker", *args], check=True, capture_output=True, text=True
        )

    def container(suffix, image, ports, env, command=()):
        name = network + "-" + suffix
        args = ["run", "-d", "--name", name, "--network", network]
        for host_port, internal in ports:
            args += ["-p", f"127.0.0.1:{host_port}:{internal}"]
        for key, value in env.items():
            args += ["-e", key + "=" + value]
        names.append(name)
        docker(*args, image, *command)
        return name

    try:
        docker("network", "create", network)
        s3_port, lake_port, api_port, db_port, cache_port = [port() for _ in range(5)]
        key, secret = "khubverify", secrets.token_hex(24)
        s3_name = container(
            "s3",
            minio_image,
            [(s3_port, 9000)],
            {"MINIO_ROOT_USER": key, "MINIO_ROOT_PASSWORD": secret},
            ["server", "/data"],
        )
        container(
            "lakefs",
            lakefs_image,
            [(lake_port, 28000)],
            {
                "LAKEFS_DATABASE_TYPE": "local",
                "LAKEFS_DATABASE_LOCAL_PATH": "/tmp/metadata",
                "LAKEFS_LISTEN_ADDRESS": "0.0.0.0:28000",
                "LAKEFS_BLOCKSTORE_TYPE": "s3",
                "LAKEFS_BLOCKSTORE_S3_ENDPOINT": f"http://{s3_name}:9000",
                "LAKEFS_BLOCKSTORE_S3_FORCE_PATH_STYLE": "true",
                "LAKEFS_BLOCKSTORE_S3_REGION": "us-east-1",
                "LAKEFS_BLOCKSTORE_S3_CREDENTIALS_ACCESS_KEY_ID": key,
                "LAKEFS_BLOCKSTORE_S3_CREDENTIALS_SECRET_ACCESS_KEY": secret,
                "LAKEFS_AUTH_ENCRYPT_SECRET_KEY": secrets.token_hex(32),
                "LAKEFS_LOGGING_LEVEL": "ERROR",
            },
            ["run"],
        )
        lake_url, s3_url, api_url = (
            f"http://127.0.0.1:{lake_port}",
            f"http://127.0.0.1:{s3_port}",
            f"http://127.0.0.1:{api_port}",
        )
        ready(lake_url + "/_health")
        setup = httpx.post(
            lake_url + "/api/v1/setup_lakefs", json={"username": "verify"}, timeout=15
        )
        setup.raise_for_status()
        credentials = setup.json().get("credentials", setup.json())
        settings = {
            "KOHAKU_HUB_BASE_URL": api_url,
            "KOHAKU_HUB_DB_BACKEND": backend,
            "KOHAKU_HUB_DATABASE_URL": "sqlite:///" + str(runtime / "hub.db"),
            "KOHAKU_HUB_S3_ENDPOINT": s3_url,
            "KOHAKU_HUB_S3_PUBLIC_ENDPOINT": s3_url,
            "KOHAKU_HUB_S3_ACCESS_KEY": key,
            "KOHAKU_HUB_S3_SECRET_KEY": secret,
            "KOHAKU_HUB_S3_BUCKET": "khub-verify",
            "KOHAKU_HUB_LAKEFS_ENDPOINT": lake_url,
            "KOHAKU_HUB_LAKEFS_ACCESS_KEY": credentials["access_key_id"],
            "KOHAKU_HUB_LAKEFS_SECRET_KEY": credentials["secret_access_key"],
            "KOHAKU_HUB_ADMIN_SECRET_TOKEN": secrets.token_hex(24),
            "KOHAKU_HUB_SESSION_SECRET": secrets.token_hex(24),
            "KOHAKU_HUB_FALLBACK_ENABLED": "false",
            "KOHAKU_HUB_REQUIRE_EMAIL_VERIFICATION": "false",
            "KOHAKU_HUB_INVITATION_ONLY": "false",
            "KOHAKU_HUB_CACHE_ENABLED": str(cache).lower(),
            "KOHAKU_HUB_LOG_DIR": str(runtime / "logs"),
            "KOHAKU_HUB_LOG_FORMAT": "file",
        }
        if backend == "postgres":
            password = secrets.token_hex(24)
            pg = container(
                "db",
                "postgres:15-alpine",
                [(db_port, 5432)],
                {
                    "POSTGRES_DB": "verify",
                    "POSTGRES_USER": "verify",
                    "POSTGRES_PASSWORD": password,
                },
            )
            for _ in range(100):
                if (
                    subprocess.run(
                        ["docker", "exec", pg, "pg_isready", "-U", "verify"],
                        capture_output=True,
                    ).returncode
                    == 0
                ):
                    break
                time.sleep(0.25)
            settings["KOHAKU_HUB_DATABASE_URL"] = (
                f"postgresql://verify:{password}@127.0.0.1:{db_port}/verify"
            )
        if cache:
            container("cache", "redis:6-alpine", [(cache_port, 6379)], {})
            settings["KOHAKU_HUB_CACHE_URL"] = f"redis://127.0.0.1:{cache_port}/0"
            settings["KOHAKU_HUB_CACHE_NAMESPACE"] = network
        private_json(runtime / "server-env.json", settings)
        log = (runtime / "server.log").open("w")
        os.chmod(runtime / "server.log", 0o600)
        server = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "commands.app",
                "serve",
                "--host",
                "127.0.0.1",
                "--port",
                str(api_port),
            ],
            cwd=ROOT,
            env={**os.environ, **settings},
            stdout=log,
            stderr=log,
        )
        ready(api_url + "/health", server)
        actors = {}
        for name in ["verify-admin", "verify-member", "verify-outsider"]:
            with httpx.Client(base_url=api_url, timeout=15) as client:
                password = secrets.token_urlsafe(20)
                client.post(
                    "/api/auth/register",
                    json={
                        "username": name,
                        "email": name + "@example.com",
                        "password": password,
                    },
                ).raise_for_status()
                client.post(
                    "/api/auth/login", json={"username": name, "password": password}
                ).raise_for_status()
                token = client.post(
                    "/api/auth/tokens/create", json={"name": "compatibility"}
                )
                token.raise_for_status()
                actors[name] = {"username": name, "token": token.json()["token"]}
        private_json(runtime / "actors.json", actors)
        env = {
            **os.environ,
            "HF_HUB_DISABLE_XET": "1",
            "HF_VERIFY_ENDPOINT": api_url,
            "HF_VERIFY_ACTORS": str(runtime / "actors.json"),
            "HF_VERIFY_SERVER_ENV": str(runtime / "server-env.json"),
        }
        tests = ["tests/test_storage_http.py", "tests/test_storage_recovery.py"]
        result = subprocess.run(
            [sys.executable, "-m", "pytest", *tests, "-q", "--tb=short"],
            cwd=ROOT,
            env=env,
        )
        code = result.returncode
        if cache and code == 0:
            code = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pytest",
                    "test/kohakuhub/test_cache.py",
                    "-q",
                    "--tb=short",
                ],
                cwd=ROOT,
                env={
                    **env,
                    "KOHAKU_HUB_CACHE_TEST_URL": settings["KOHAKU_HUB_CACHE_URL"],
                },
            ).returncode
    finally:
        if keep:
            typer.echo(f"本轮隔离服务与私密配置保留在 {runtime}")
        else:
            if server is not None:
                server.terminate()
                try:
                    server.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()
            for name in reversed(names):
                subprocess.run(["docker", "rm", "-f", "-v", name], capture_output=True)
            subprocess.run(["docker", "network", "rm", network], capture_output=True)
            import shutil

            if code == 0:
                shutil.rmtree(runtime)
            else:
                typer.echo(f"服务已清理；失败日志与私密配置保留在 {runtime}")
    raise typer.Exit(code)


if __name__ == "__main__":
    typer.run(main)
