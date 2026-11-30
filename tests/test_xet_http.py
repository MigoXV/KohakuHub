"""Exercise the published HF protocols against the isolated real storage stack."""

import hashlib
import json
import os
import subprocess
import sys
import time
from contextlib import closing
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

import httpx
import pytest
from huggingface_hub import HfApi

pytestmark = pytest.mark.skipif(
    not os.getenv("HF_VERIFY_XET_INSTANCE"), reason="需要独立 Shardline 验证实例"
)


@pytest.fixture
def instance(tmp_path):
    runtime = Path(os.environ["HF_VERIFY_XET_INSTANCE"])
    endpoint = json.loads((runtime / "instance.json").read_text())["endpoint"]
    actors = json.loads((runtime / "actors.json").read_text())
    owner = actors["verify-admin"]
    env = {
        **os.environ,
        "HF_ENDPOINT": endpoint,
        "HF_TOKEN": owner["token"],
        "HF_HOME": str(tmp_path / "hf"),
        "HF_HUB_DISABLE_TELEMETRY": "1",
        "HF_HUB_DISABLE_XET": "0",
        "HF_HUB_DISABLE_PROGRESS_BARS": "1",
    }
    return endpoint, owner, actors["verify-outsider"], env


def hf(env, *args):
    result = subprocess.run(
        [str(Path(sys.executable).with_name("hf")), *args],
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    return result.stdout


@pytest.mark.skipif(
    os.getenv("HF_VERIFY_XET_MIGRATION") != "1",
    reason="验证实例需要启用自动 LFS 到 Xet 迁移",
)
@pytest.mark.parametrize(
    ("kind", "filename"), [("model", "weights.bin"), ("dataset", "data.parquet")]
)
def test_legacy_objects_gain_xet_without_changing_commits(
    instance, tmp_path, kind, filename
):
    endpoint, owner, _, env = instance
    api = HfApi(endpoint=endpoint, token=owner["token"])
    repo = f"{owner['username']}/legacy-xet-{uuid4().hex[:12]}"
    repo_path = repo if kind == "model" else f"datasets/{repo}"
    legacy = {**env, "HF_HUB_DISABLE_XET": "1"}
    headers = {"Authorization": f"Bearer {owner['token']}"}
    api.create_repo(repo, repo_type=kind, private=True)
    try:
        readme = tmp_path / "README.md"
        readme.write_text("# Legacy uploads\n")
        old_api = HfApi(
            endpoint=endpoint,
            token=owner["token"],
            headers={"X-Kohaku-Xet-Migration": "1"},
        )
        old_api.upload_file(
            repo_id=repo,
            repo_type=kind,
            path_or_fileobj=readme,
            path_in_repo="README.md",
        )
        source = tmp_path / filename
        versions = {}
        for prefix in (b"old", b"new"):
            content = (prefix + repo.encode()) * 8000
            source.write_bytes(content)
            hf(legacy, "upload", repo, str(source), filename, "--type", kind)
            versions[api.repo_info(repo, repo_type=kind).sha] = content
        current = next(reversed(versions))
        deadline = time.monotonic() + 60
        with httpx.Client(
            headers=headers, follow_redirects=True, trust_env=False
        ) as client:
            for revision, content in versions.items():
                url = f"{endpoint}/{repo_path}/resolve/{revision}/{filename}"
                while True:
                    metadata = client.head(url).raise_for_status()
                    if metadata.headers.get("X-Xet-Hash"):
                        break
                    assert (
                        time.monotonic() < deadline
                    ), f"LFS object at {revision} never gained an Xet mapping"
                    time.sleep(0.5)
                assert (
                    metadata.headers["X-Linked-Etag"]
                    == hashlib.sha256(content).hexdigest()
                )
                assert client.get(url).raise_for_status().content == content
                partial = client.get(url, headers={"Range": "bytes=2-8"})
                assert partial.status_code == 206 and partial.content == content[2:9]
            regular = client.head(
                f"{endpoint}/{repo_path}/resolve/main/README.md"
            ).raise_for_status()
            assert "X-Xet-Hash" not in regular.headers
            entries = {
                item.path: item for item in api.list_repo_tree(repo, repo_type=kind)
            }
            assert entries["README.md"].lfs is None
            assert entries[filename].lfs is not None
            assert api.repo_info(repo, repo_type=kind).sha == current
    finally:
        api.delete_repo(repo, repo_type=kind)


def test_bucket_cli_and_permissions(instance, tmp_path):
    endpoint, owner, outsider, env = instance
    name = f"bucket-{uuid4().hex[:12]}"
    bucket = f"{owner['username']}/{name}"
    uri = f"hf://buckets/{bucket}"
    api = HfApi(endpoint=endpoint, token=owner["token"])
    hf(env, "buckets", "create", name, "--private")
    try:
        source = tmp_path / "source"
        source.mkdir()
        (source / "nested").mkdir()
        (source / "nested" / "测试.bin").write_bytes(b"bucket content" * 1000)
        (source / "empty.txt").touch()
        hf(env, "sync", str(source), uri)
        assert api.bucket_info(bucket).total_files == 2
        assert {item.path for item in api.list_bucket_tree(bucket, recursive=True)} == {
            "nested/测试.bin",
            "empty.txt",
        }
        assert api.list_buckets() is not None
        auth = {"Authorization": f"Bearer {owner['token']}"}
        ready = f"{endpoint}/buckets/{bucket}/resolve/nested/测试.bin"
        response = httpx.get(ready, headers={**auth, "Range": "bytes=0-5"}, timeout=30)
        assert response.status_code == 206
        assert response.content == b"bucket"
        assert (
            httpx.get(
                ready, headers={"Authorization": f"Bearer {outsider['token']}"}
            ).status_code
            == 404
        )
        token_url = f"{endpoint}/api/buckets/{bucket}/xet-write-token"
        assert (
            httpx.get(
                token_url, headers={"Authorization": f"Bearer {outsider['token']}"}
            ).status_code
            == 404
        )
        hf(env, "buckets", "cp", uri + "/nested/测试.bin", str(tmp_path / "file.bin"))
        assert (tmp_path / "file.bin").read_bytes() == (
            source / "nested" / "测试.bin"
        ).read_bytes()
        hf(env, "sync", uri, str(tmp_path / "destination"))
        assert (tmp_path / "destination" / "nested" / "测试.bin").read_bytes() == (
            tmp_path / "file.bin"
        ).read_bytes()
        (source / "empty.txt").unlink()
        (source / "nested" / "测试.bin").write_bytes(b"short update")
        hf(env, "sync", str(source), uri, "--delete")
        assert [item.path for item in api.list_bucket_tree(bucket, recursive=True)] == [
            "nested/测试.bin"
        ]
        hf(env, "buckets", "rm", uri + "/nested/测试.bin", "--yes")
        assert api.bucket_info(bucket).total_files == 0
    finally:
        api.delete_bucket(bucket, missing_ok=True)


@pytest.mark.parametrize("kind", ["model", "dataset"])
def test_repo_xet_upload_download(instance, tmp_path, kind):
    endpoint, owner, _, env = instance
    repo = f"{owner['username']}/xet-{uuid4().hex[:12]}"
    api = HfApi(endpoint=endpoint, token=owner["token"])
    auth = {"Authorization": f"Bearer {owner['token']}"}
    path = tmp_path / "weights.safetensors"
    path.write_bytes(b"a native Xet transfer" * 32768)
    api.create_repo(repo, repo_type=kind, private=True)
    try:
        hf(env, "upload", repo, str(path), path.name, "--type", kind)
        committed = api.repo_info(repo, repo_type=kind).sha
        hf(env, "upload", repo, str(path), path.name, "--type", kind)
        assert api.repo_info(repo, repo_type=kind).sha == committed
        prefix = f"datasets/{repo}" if kind == "dataset" else repo
        response = httpx.head(
            f"{endpoint}/{prefix}/resolve/main/{path.name}",
            headers=auth,
        )
        response.raise_for_status()
        assert len(response.headers["X-Xet-Hash"]) == 64
        hf(
            env,
            "download",
            repo,
            path.name,
            "--type",
            kind,
            "--local-dir",
            str(tmp_path / "download"),
        )
        assert (tmp_path / "download" / path.name).read_bytes() == path.read_bytes()
        # No Xet client is required to fetch the same version over the legacy LFS path.
        fallback = httpx.get(
            f"{endpoint}/{prefix}/resolve/main/{path.name}",
            follow_redirects=True,
            headers=auth,
        )
        assert fallback.content == path.read_bytes()

        if kind == "dataset":
            old_repo = repo
            renamed = f"{old_repo}-语音"
            httpx.post(
                f"{endpoint}/api/repos/move",
                headers=auth,
                json={"type": kind, "fromRepo": old_repo, "toRepo": renamed},
            ).raise_for_status()
            repo = renamed
            historical = httpx.head(
                f"{endpoint}/datasets/{old_repo}/resolve/{committed}/{path.name}",
                headers=auth,
            ).raise_for_status()
            assert historical.headers["X-Xet-Hash"] == response.headers["X-Xet-Hash"]
            refresh = historical.headers["X-Xet-Refresh-Route"]
            assert f"/api/datasets/{quote(repo, safe='/')}/xet-read-token/" in refresh
            assert httpx.get(refresh, headers=auth).status_code == 200
            assert (
                httpx.get(
                    f"{endpoint}/api/datasets/{old_repo}/xet-write-token/main",
                    headers=auth,
                ).status_code
                == 404
            )
    finally:
        httpx.request(
            "DELETE",
            f"{endpoint}/api/repos/delete",
            headers=auth,
            json={"type": kind, "name": repo.split("/", 1)[1]},
        ).raise_for_status()


@pytest.mark.skipif(
    not os.getenv("HF_VERIFY_XET_DEFER_LFS_MIRROR"), reason="需要延迟兼容副本模式"
)
def test_xet_reference_legacy_download_copy_and_preview(instance, tmp_path):
    import boto3
    import pyarrow as pa
    import pyarrow.parquet as pq
    from botocore.exceptions import ClientError
    from huggingface_hub import CommitOperationCopy

    endpoint, owner, outsider, env = instance
    api = HfApi(endpoint=endpoint, token=owner["token"])
    repo = f"{owner['username']}/xet-refs-{uuid4().hex[:12]}"
    path = tmp_path / "数据.parquet"
    pq.write_table(pa.table({"value": ["test", "extra"], "count": [1, 2]}), path)
    content = path.read_bytes()
    auth = {"Authorization": f"Bearer {owner['token']}"}
    digest = hashlib.sha256(content).hexdigest()
    obj = {"oid": digest, "size": len(content)}
    api.create_repo(repo, repo_type="dataset", private=True)
    try:
        hf(env, "upload", repo, str(path), path.name, "--type", "dataset")
        runtime = Path(os.environ["HF_VERIFY_XET_INSTANCE"])
        settings = json.loads((runtime / "server-env.json").read_text())
        with closing(
            boto3.client(
                "s3",
                endpoint_url=settings["KOHAKU_HUB_S3_ENDPOINT"],
                aws_access_key_id=settings["KOHAKU_HUB_S3_ACCESS_KEY"],
                aws_secret_access_key=settings["KOHAKU_HUB_S3_SECRET_KEY"],
                region_name="us-east-1",
            )
        ) as s3:
            with pytest.raises(ClientError) as exc:
                s3.head_object(
                    Bucket=settings["KOHAKU_HUB_S3_BUCKET"],
                    Key=f"lfs/{digest[:2]}/{digest[2:4]}/{digest}",
                )
            assert exc.value.response["ResponseMetadata"]["HTTPStatusCode"] == 404
        resolve = f"{endpoint}/datasets/{repo}/resolve/main/{path.name}"
        assert httpx.get(resolve).status_code == 404
        redirect = httpx.get(resolve, headers=auth)
        assert redirect.status_code == 302
        signed = redirect.headers["Location"]
        assert "/xet-download/" in signed
        assert httpx.head(signed).headers["Content-Length"] == str(len(content))
        subset = httpx.get(signed, headers={"Range": "bytes=6-11"})
        assert subset.status_code == 206 and subset.content == content[6:12]
        assert subset.headers["Content-Range"] == f"bytes 6-11/{len(content)}"
        assert httpx.get(signed, headers={"Range": "bytes=-0"}).status_code == 416
        assert httpx.get(signed.replace(digest, "0" * 64, 1)).status_code == 404

        batch = f"{endpoint}/datasets/{repo}.git/info/lfs/objects/batch"
        request = {"operation": "download", "objects": [obj]}
        denied = httpx.post(
            batch,
            json=request,
            headers={"Authorization": f"Bearer {outsider['token']}"},
        )
        assert denied.status_code == 404
        download = httpx.post(batch, json=request, headers=auth).json()["objects"][0]
        assert httpx.get(download["actions"]["download"]["href"]).content == content

        api.create_commit(
            repo,
            repo_type="dataset",
            operations=[CommitOperationCopy(path.name, "copy.parquet")],
            commit_message="Copy native Xet file",
        )
        copied = f"{endpoint}/datasets/{repo}/resolve/main/copy.parquet"
        assert httpx.get(copied, headers=auth, follow_redirects=True).content == content
        preview = httpx.post(
            f"{endpoint}/api/dataset-viewer/{repo}/rows",
            headers=auth,
            json={"path": "copy.parquet", "limit": 1},
        )
        preview.raise_for_status()
        assert preview.json()["rows"] == [["test", 1]]

        # Branch restores use copyFile directly and must carry the storage marker.
        operations = [
            {"key": "header", "value": {"summary": "Copy by immutable reference"}},
            {
                "key": "copyFile",
                "value": {"srcPath": "copy.parquet", "path": "restored.parquet"},
            },
        ]
        copied_commit = httpx.post(
            f"{endpoint}/api/datasets/{repo}/commit/main",
            headers={**auth, "Content-Type": "application/x-ndjson"},
            content="\n".join(json.dumps(op) for op in operations),
        )
        copied_commit.raise_for_status()
        moved = repo + "-moved"
        api.move_repo(repo, moved, repo_type="dataset")
        repo = moved
        restored = f"{endpoint}/datasets/{repo}/resolve/main/restored.parquet"
        assert (
            httpx.get(restored, headers=auth, follow_redirects=True).content == content
        )
    finally:
        api.delete_repo(repo, repo_type="dataset", missing_ok=True)


def test_private_dataset_readme_is_served_without_storage_redirect(instance):
    endpoint, owner, outsider, _ = instance
    api = HfApi(endpoint=endpoint, token=owner["token"])
    repo = f"{owner['username']}/readme-{uuid4().hex[:12]}"
    path = f"/api/datasets/{repo}/readme"
    auth = {"Authorization": f"Bearer {owner['token']}"}
    other = {"Authorization": f"Bearer {outsider['token']}"}
    readme = "# 样本说明\n\n---\n".encode()
    api.create_repo(repo, repo_type="dataset", private=True)
    try:
        with httpx.Client(base_url=endpoint) as client:
            assert client.get(path, headers=auth).status_code == 404
            created = api.upload_file(
                repo_id=repo,
                repo_type="dataset",
                path_or_fileobj=readme,
                path_in_repo="Readme.md",
            )
            params = {"revision": created.oid, "filename": "Readme.md"}
            response = client.get(path, headers=auth, params=params)
            assert response.status_code == 200
            assert response.content == readme
            assert response.headers["Content-Type"].startswith("text/plain")
            assert response.headers["Cache-Control"] == "private, no-store"
            assert client.get(path, headers=other, params=params).status_code == 404
            assert client.get(path, params=params).status_code == 404
            assert (
                client.get(
                    path, headers=auth, params={"filename": "../Readme.md"}
                ).status_code
                == 422
            )
    finally:
        api.delete_repo(repo, repo_type="dataset", missing_ok=True)


def test_bucket_copy_move_and_case_sensitive_prefix(instance, tmp_path):
    endpoint, owner, outsider, env = instance
    prefix = f"{owner['username']}/bucket-{uuid4().hex[:12]}"
    source, destination, moved = (f"{prefix}-{suffix}" for suffix in ("a", "b", "c"))
    api = HfApi(endpoint=endpoint, token=owner["token"])
    api.create_bucket(source, private=True)
    api.create_bucket(destination, private=True)
    try:
        api.batch_bucket_files(
            source, add=[(b"uppercase", "Dir/file"), (b"lowercase", "dir/file")]
        )
        assert [item.path for item in api.list_bucket_tree(source, prefix="dir")] == [
            "dir/file"
        ]
        assert [item.path for item in api.list_bucket_tree(source)] == ["Dir", "dir"]
        hf(
            env,
            "buckets",
            "cp",
            f"hf://buckets/{source}/Dir/file",
            f"hf://buckets/{destination}/copy",
        )
        api.move_bucket(destination, moved)
        url = f"{endpoint}/buckets/{moved}/resolve/copy"
        private = httpx.get(
            url, headers={"Authorization": f"Bearer {outsider['token']}"}
        )
        assert private.status_code == 404
        api.update_bucket_settings(moved, private=False)
        downloaded = httpx.get(url, headers={"Range": "bytes=-4"})
        assert downloaded.status_code == 206
        assert downloaded.content == b"case"
        hf(env, "buckets", "cp", f"hf://buckets/{moved}/copy", str(tmp_path / "copy"))
        assert (tmp_path / "copy").read_bytes() == b"uppercase"
    finally:
        for name in (source, destination, moved):
            api.delete_bucket(name, missing_ok=True)
