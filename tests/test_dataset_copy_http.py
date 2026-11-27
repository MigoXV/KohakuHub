"""复制操作经真实 LakeFS、S3 与可选的 Shardline 端到端验证。"""

import hashlib
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from huggingface_hub import HfApi

pytestmark = pytest.mark.skipif(
    not os.getenv("HF_VERIFY_DATASET_COPY_INSTANCE"), reason="需要独立的存储验证实例"
)


@pytest.fixture
def instance():
    runtime = Path(os.environ["HF_VERIFY_DATASET_COPY_INSTANCE"])
    config = json.loads((runtime / "instance.json").read_text())
    actors = json.loads((runtime / "actors.json").read_text())
    return config, actors


def auth(actor):
    return {"Authorization": f"Bearer {actor['token']}"}


def upload(config, actor, path, repo, tmp_path, *, xet):
    env = {
        **os.environ,
        "HF_ENDPOINT": config["endpoint"],
        "HF_TOKEN": actor["token"],
        "HF_HOME": str(tmp_path / "hf"),
        "HF_HUB_DISABLE_XET": "0" if xet else "1",
        "HF_HUB_DISABLE_TELEMETRY": "1",
    }
    result = subprocess.run(
        [
            str(Path(sys.executable).with_name("hf")),
            "upload",
            repo,
            str(path),
            path.name,
            "--type",
            "dataset",
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert result.returncode == 0, result.stderr


def test_copy_historical_private_dataset_through_read_permission(instance, tmp_path):
    config, actors = instance
    owner, reader, outsider = (
        actors[f"verify-{role}"] for role in ("admin", "member", "outsider")
    )
    owner_api = HfApi(endpoint=config["endpoint"], token=owner["token"])
    reader_api = HfApi(endpoint=config["endpoint"], token=reader["token"])
    label = uuid4().hex[:10]
    org = f"copy-org-{label}"
    source = f"{org}/source"
    public = f"{reader['username']}/copy-{label}"
    hidden = f"{reader['username']}/copy-private-{label}"
    chained = f"{reader['username']}/copy-chained-{label}"
    native = bool(config.get("cas"))
    with httpx.Client(
        base_url=config["endpoint"], timeout=60, trust_env=False
    ) as client:
        client.post(
            "/org/create", json={"name": org}, headers=auth(owner)
        ).raise_for_status()
        client.post(
            f"/org/{org}/members",
            json={"username": reader["username"], "role": "read"},
            headers=auth(owner),
        ).raise_for_status()
        owner_api.create_repo(source, repo_type="dataset", private=True)
        path = tmp_path / "sample.parquet"
        original = b"historical bytes" * 30_000
        path.write_bytes(original)
        try:
            owner_api.upload_file(
                repo_id=source,
                repo_type="dataset",
                path_or_fileobj=b"# Copied dataset",
                path_in_repo="README.md",
            )
            upload(config, owner, path, source, tmp_path, xet=native)
            old = owner_api.dataset_info(source).sha
            path.write_bytes(b"current bytes" * 40_000)
            upload(config, owner, path, source, tmp_path, xet=native)
            endpoint = f"/api/datasets/{source}/duplicate"
            payload = {"repository": public, "revision": old, "visibility": "public"}
            quota_target = f"{org}/over-quota"
            client.put(
                f"/api/quota/{org}", headers=auth(owner), json={"quota_bytes": 1}
            ).raise_for_status()
            quota = client.post(
                endpoint,
                headers=auth(owner),
                json={**payload, "repository": quota_target},
            )
            assert quota.status_code == 400 and "quota exceeded" in quota.text
            assert (
                client.get(
                    f"/api/datasets/{quota_target}", headers=auth(owner)
                ).status_code
                == 404
            )
            assert client.post(endpoint, json=payload).status_code == 401
            assert (
                client.post(
                    endpoint,
                    headers=auth(outsider),
                    json={**payload, "repository": f"{outsider['username']}/denied"},
                ).status_code
                == 404
            )
            assert (
                client.post(
                    endpoint,
                    headers=auth(reader),
                    json={**payload, "repository": f"{org}/denied"},
                ).status_code
                == 403
            )
            with ThreadPoolExecutor(2) as pool:
                responses = list(
                    pool.map(
                        lambda _: client.post(
                            endpoint, headers=auth(reader), json=payload
                        ),
                        range(2),
                    )
                )
            assert sorted(r.status_code for r in responses) == [200, 409], [
                r.text for r in responses
            ]
            success = next(r for r in responses if r.is_success).json()
            assert success["repo_id"] == public and success["filesCopyPending"] is False
            result = subprocess.run(
                [
                    str(Path(sys.executable).with_name("hf")),
                    "repos",
                    "duplicate",
                    source,
                    hidden,
                    "--type",
                    "dataset",
                ],
                env={
                    **os.environ,
                    "HF_ENDPOINT": config["endpoint"],
                    "HF_TOKEN": reader["token"],
                    "HF_HOME": str(tmp_path / "copy-home"),
                },
                capture_output=True,
                text=True,
                timeout=120,
            )
            assert result.returncode == 0, result.stderr
            assert reader_api.dataset_info(hidden).private
            assert client.get(f"/api/datasets/{hidden}").status_code == 404
            owner_api.delete_repo(source, repo_type="dataset")
            links = client.head(
                f"/datasets/{public}/resolve/main/{path.name}"
            ).raise_for_status()
            assert bool(links.headers.get("X-Xet-Hash")) is native
            assert (
                links.headers["X-Linked-Etag"] == hashlib.sha256(original).hexdigest()
            )
            assert (
                client.get(
                    f"/datasets/{public}/resolve/main/{path.name}",
                    follow_redirects=True,
                )
                .raise_for_status()
                .content
                == original
            )
            assert (
                client.get(
                    f"/datasets/{public}/resolve/main/README.md", follow_redirects=True
                )
                .raise_for_status()
                .content
                == b"# Copied dataset"
            )
            assert (
                client.get(
                    f"/datasets/{hidden}/resolve/main/{path.name}",
                    headers=auth(reader),
                    follow_redirects=True,
                )
                .raise_for_status()
                .content
                == path.read_bytes()
            )
            if native:
                result = subprocess.run(
                    [
                        str(Path(sys.executable).with_name("hf")),
                        "download",
                        public,
                        path.name,
                        "--type",
                        "dataset",
                        "--local-dir",
                        str(tmp_path / "download"),
                    ],
                    env={
                        **os.environ,
                        "HF_ENDPOINT": config["endpoint"],
                        "HF_HUB_DISABLE_XET": "0",
                        "HF_HOME": str(tmp_path / "download-home"),
                        "HF_TOKEN": reader["token"],
                    },
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
                assert result.returncode == 0, result.stderr
                assert (tmp_path / "download" / path.name).read_bytes() == original
                target_token = (
                    client.get(
                        f"/api/datasets/{public}/xet-write-token/main",
                        headers=auth(reader),
                    )
                    .raise_for_status()
                    .json()["accessToken"]
                )
                read_token = (
                    client.get(
                        f"/api/datasets/{public}/xet-read-token/main",
                        headers=auth(reader),
                    )
                    .raise_for_status()
                    .json()["accessToken"]
                )
                direct = client.post(
                    config["cas"] + "/v1/hub/xet-copy-references",
                    headers={
                        "Authorization": f"Bearer {target_token}",
                        "X-Source-Authorization": f"Bearer {read_token}",
                    },
                    json=[
                        {
                            "sha256": hashlib.sha256(original).hexdigest(),
                            "xet_hash": links.headers["X-Xet-Hash"],
                            "size": len(original),
                        }
                    ],
                )
                assert direct.status_code == 403
                reader_api.duplicate_repo(public, to_id=chained, repo_type="dataset")
                task = (
                    client.request(
                        "DELETE",
                        "/api/repos/delete",
                        headers=auth(reader),
                        json={"type": "dataset", "name": public.split("/")[1]},
                    )
                    .raise_for_status()
                    .json()["cleanup"]
                )
                deadline = time.monotonic() + 30
                while task["state"] != "completed":
                    assert time.monotonic() < deadline, task
                    time.sleep(0.5)
                    task = (
                        client.get(
                            f"/api/repos/cleanup/{task['id']}", headers=auth(reader)
                        )
                        .raise_for_status()
                        .json()
                    )
                assert (
                    client.head(
                        config["cas"] + "/v1/files/" + links.headers["X-Xet-Hash"],
                        headers={"Authorization": f"Bearer {read_token}"},
                    ).status_code
                    == 404
                )
                if os.getenv("HF_VERIFY_DATASET_COPY_GC") == "1":
                    cas_container = config["network"] + "-cas"
                    assert cas_container.startswith("khub-verify-")
                    assert cas_container in config["containers"]
                    gc = subprocess.run(
                        [
                            "docker",
                            "exec",
                            cas_container,
                            "shardline",
                            "gc",
                            "--mark",
                            "--sweep",
                        ],
                        capture_output=True,
                        text=True,
                        timeout=120,
                    )
                    assert gc.returncode == 0, gc.stderr
                assert (
                    client.get(
                        f"/datasets/{chained}/resolve/main/{path.name}",
                        follow_redirects=True,
                    )
                    .raise_for_status()
                    .content
                    == original
                )
        finally:
            reader_api.delete_repo(public, repo_type="dataset", missing_ok=True)
            reader_api.delete_repo(hidden, repo_type="dataset", missing_ok=True)
            reader_api.delete_repo(chained, repo_type="dataset", missing_ok=True)
            owner_api.delete_repo(source, repo_type="dataset", missing_ok=True)
            client.delete(f"/org/{org}", headers=auth(owner)).raise_for_status()


def test_copy_reconciles_interrupted_staging(instance):
    config, actors = instance
    actor = actors["verify-admin"]
    api = HfApi(endpoint=config["endpoint"], token=actor["token"])
    nonce = uuid4().hex[:10]
    source = f"{actor['username']}/copy-recovery-{nonce}"
    target_name = f"copy-recovered-{nonce}"
    target = f"{actor['username']}/{target_name}"
    api.create_repo(source, repo_type="dataset", private=True)
    try:
        api.upload_file(
            repo_id=source,
            repo_type="dataset",
            path_or_fileobj=b"# Recovery",
            path_in_repo="README.md",
        )
        script = """
import asyncio, json, os, sys
from pathlib import Path
settings = json.loads((Path(sys.argv[1]) / 'server-env.json').read_text())
os.environ.update(settings)
from kohakuhub.application import dataset_copy
from kohakuhub.db import DatasetCopy, Repository, User
from kohakuhub.db_operations import get_repository
from kohakuhub.utils.lakefs import lakefs_repo_name, get_lakefs_client

async def run(source_name, target_name):
    owner = User.get(User.username == 'verify-admin')
    target = f'{owner.username}/{target_name}'
    source = get_repository('dataset', owner.username, source_name)
    storage = lakefs_repo_name('dataset', target)
    stage = dataset_copy.stage_entries
    cleanup = dataset_copy.clean_copy

    async def interrupted(*args):
        raise RuntimeError('isolated fixture staging interrupted')

    try:
        dataset_copy.stage_entries = dataset_copy.clean_copy = interrupted
        try:
            await dataset_copy.duplicate_dataset(owner, source, owner.username, target_name, True, 'main')
        except RuntimeError as exc:
            assert str(exc) == 'isolated fixture staging interrupted'
        else:
            raise AssertionError('staging unexpectedly succeeded')
        assert not Repository.select().where(Repository.full_id == target).exists()
        assert DatasetCopy.get_or_none(DatasetCopy.storage_repo == storage)
    finally:
        dataset_copy.stage_entries = stage
        dataset_copy.clean_copy = cleanup

    for _ in range(15):
        await dataset_copy.recover_dataset_copies()
        if not DatasetCopy.get_or_none(DatasetCopy.storage_repo == storage):
            break
        await asyncio.sleep(0.5)
    assert not await get_lakefs_client().repository_exists(storage)
    assert not DatasetCopy.get_or_none(DatasetCopy.storage_repo == storage)
    copied = await dataset_copy.duplicate_dataset(owner, source, owner.username, target_name, True, 'main')
    assert copied.full_id == target
    await get_lakefs_client().aclose()

asyncio.run(run(sys.argv[2], sys.argv[3]))
"""
        result = subprocess.run(
            [
                sys.executable,
                "-c",
                script,
                os.environ["HF_VERIFY_DATASET_COPY_INSTANCE"],
                source.split("/")[1],
                target_name,
            ],
            capture_output=True,
            text=True,
            timeout=60,
        )
        assert result.returncode == 0, result.stderr[-3000:]
    finally:
        api.delete_repo(target, repo_type="dataset", missing_ok=True)
        api.delete_repo(source, repo_type="dataset", missing_ok=True)
