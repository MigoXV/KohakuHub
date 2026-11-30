"""显式选择真实存储服务；不依赖 TestClient 或存储 mock。

HF_VERIFY_ACTORS 指向私密的 {username: {username, token}} JSON 文件。
HF_VERIFY_ENDPOINT 指向隔离测试服务。默认不对任何服务发起写入。
"""

import base64
import json
import os
import uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

import httpx
import pytest
from huggingface_hub import HfApi, hf_hub_download

pytestmark = pytest.mark.skipif(
    not os.getenv("HF_VERIFY_ENDPOINT"), reason="需要显式设置隔离存储服务"
)


@pytest.fixture
def storage_repo():
    endpoint = os.environ["HF_VERIFY_ENDPOINT"]
    actors = json.loads(Path(os.environ["HF_VERIFY_ACTORS"]).read_text())
    actor = next(iter(actors.values()))
    api = HfApi(endpoint=endpoint, token=actor["token"])
    rid = f"{actor['username']}/storage-{uuid.uuid4().hex[:10]}"
    api.create_repo(rid, private=True)
    with httpx.Client(
        base_url=endpoint,
        headers={"Authorization": "Bearer " + actor["token"]},
        timeout=30,
    ) as client:
        try:
            yield api, rid, client
        finally:
            r = client.request(
                "DELETE",
                "/api/repos/delete",
                json={
                    "name": rid.split("/")[1],
                    "organization": rid.split("/")[0],
                    "type": "model",
                },
            )
            assert r.status_code == 200, r.text
            assert r.headers["X-Cleanup-State"] in {"completed", "pending"}, r.text
            assert client.get("/api/models/" + rid).status_code == 404


def commit(client, rid, operations, parent=None):
    header = {"summary": "atomic verification"}
    if parent:
        header["parentCommit"] = parent
    body = "\n".join(
        json.dumps(x) for x in [{"key": "header", "value": header}] + operations
    )
    return client.post(
        f"/api/models/{rid}/commit/main",
        content=body,
        headers={"Content-Type": "application/x-ndjson"},
    )


def file(path, data):
    return {
        "key": "file",
        "value": {
            "path": path,
            "content": base64.b64encode(data).decode(),
            "encoding": "base64",
        },
    }


def test_shared_sdk_cache_and_target_dedup(storage_repo, tmp_path):
    api, rid, c = storage_repo
    old = api.upload_file(
        repo_id=rid,
        path_or_fileobj=b"main",
        path_in_repo="note.txt",
        commit_message="main",
    )
    assert api.model_info(rid).sha == old.oid
    listed = next(
        model for model in api.list_models(author=rid.split("/")[0]) if model.id == rid
    )
    assert listed.sha == old.oid
    tree = c.get(f"/api/models/{rid}/tree/main", params={"expand": "true"})
    assert tree.status_code == 200, tree.text
    assert tree.json()[0]["lastCommit"]["id"] == old.oid
    assert c.get(f"/api/models/{rid}/commit/{old.oid}").json()["id"] == old.oid
    api.create_branch(rid, branch="feature")
    branch = api.upload_file(
        repo_id=rid,
        path_or_fileobj=b"feature",
        path_in_repo="note.txt",
        revision="feature",
        commit_message="feature",
    )

    def download(revision):
        return Path(
            hf_hub_download(
                rid,
                "note.txt",
                revision=revision,
                endpoint=api.endpoint,
                token=api.token,
                cache_dir=tmp_path,
            )
        ).read_bytes()

    assert download("main") == b"main"
    assert download("feature") == b"feature"
    assert download(old.oid) == b"main"
    assert (
        c.head(f"/{rid}/resolve/main/note.txt").headers["ETag"]
        != c.head(f"/{rid}/resolve/feature/note.txt").headers["ETag"]
    )
    assert (
        api.model_info(rid, revision="feature", files_metadata=True).siblings[0].blob_id
    )
    api.upload_file(
        repo_id=rid,
        path_or_fileobj=b"feature",
        path_in_repo="note.txt",
        commit_message="main gets branch bytes",
    )
    assert download("main") == b"feature"
    assert download(old.oid) == b"main"
    assert branch.oid != old.oid
    assert not any(
        x.name.startswith("hf-txn-") for x in api.list_repo_refs(rid).branches
    )


def test_invalid_and_failed_operations_never_leak(storage_repo):
    api, rid, c = storage_repo
    for second in [
        {
            "key": "file",
            "value": {"path": "bad.txt", "content": "AA?", "encoding": "base64"},
        },
        {"key": "copyFile", "value": {"path": "bad.txt", "srcPath": "absent.txt"}},
    ]:
        result = commit(c, rid, [file("must-not-leak.txt", b"never"), second])
        assert result.status_code in {400, 404}, result.text
        assert c.head(f"/{rid}/resolve/main/must-not-leak.txt").status_code == 404
        assert "must-not-leak.txt" not in api.list_repo_files(rid)
    result = commit(c, rid, [file("valid.txt", b"valid")])
    assert result.status_code == 200, result.text
    assert api.list_repo_files(rid) == ["valid.txt"]


def test_parent_cas_pr_and_gated(storage_repo):
    api, rid, c = storage_repo
    parent = api.model_info(rid).sha

    def upload(index):
        return commit(c, rid, [file(f"{index}.txt", str(index).encode())], parent)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(upload, [1, 2]))
    assert sorted(r.status_code for r in results) == [200, 412]
    assert len(api.list_repo_files(rid)) == 1
    assert (
        c.post(f"/api/models/{rid}/commit/main?create_pr=1", content="").status_code
        == 501
    )
    assert (
        c.put(f"/api/models/{rid}/settings", json={"gated": "auto"}).status_code == 501
    )


def test_parallel_commits_without_parent_keep_both_files(storage_repo):
    api, rid, client = storage_repo

    def submit(index):
        return commit(client, rid, [file(f"{index}.txt", str(index).encode())])

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(submit, (1, 2)))
    assert [response.status_code for response in responses] == [200, 200]
    assert set(api.list_repo_files(rid)) == {"1.txt", "2.txt"}


@pytest.mark.skipif(
    not os.getenv("HF_VERIFY_SERVER_ENV"), reason="需要隔离服务的管理配置"
)
def test_parallel_staging_respects_shared_namespace_quota(storage_repo):
    api, first, client = storage_repo
    namespace = first.split("/", 1)[0]
    second = f"{namespace}/quota-{uuid.uuid4().hex[:10]}"
    api.create_repo(second, private=True)
    settings = json.loads(Path(os.environ["HF_VERIFY_SERVER_ENV"]).read_text())
    assert settings["KOHAKU_HUB_BASE_URL"] == api.endpoint
    auth = {"X-Admin-Token": settings["KOHAKU_HUB_ADMIN_SECRET_TOKEN"]}
    quota = f"/admin/api/quota/{namespace}"
    update_quota = f"/admin/api/users/{namespace}/quota"
    payload = b"quota-race-test"
    previous = client.get(quota, headers=auth)
    previous.raise_for_status()
    original = {
        name: previous.json()[name]
        for name in ("private_quota_bytes", "public_quota_bytes")
    }
    try:
        current = client.post(quota + "/recalculate", headers=auth)
        current.raise_for_status()
        start = current.json()["recalculated"]["private_bytes"]
        client.put(
            update_quota,
            headers=auth,
            json={**original, "private_quota_bytes": start + len(payload)},
        ).raise_for_status()
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(
                pool.map(
                    lambda rid: commit(client, rid, [file("quota.txt", payload)]),
                    (first, second),
                )
            )
        assert sorted(r.status_code for r in responses) == [200, 400]
        assert (
            sum("quota.txt" in api.list_repo_files(rid) for rid in (first, second)) == 1
        )
    finally:
        client.put(update_quota, headers=auth, json=original).raise_for_status()
        api.delete_repo(second, missing_ok=True)


def test_lfs_unicode_and_tags(storage_repo):
    api, rid, c = storage_repo
    data = b"test LFS bytes" * 32
    result = api.upload_file(
        repo_id=rid,
        path_or_fileobj=data,
        path_in_repo="参数.safetensors",
        commit_message="LFS",
    )
    api.create_tag(rid, tag="v1", revision=result.oid)
    assert (
        c.get(f"/{rid}/resolve/v1/参数.safetensors", follow_redirects=True).content
        == data
    )
    info = api.model_info(rid, files_metadata=True)
    assert info.siblings[0].lfs.sha256
    tree = list(api.list_repo_tree(rid, expand=True))
    assert tree[0].blob_id == info.siblings[0].blob_id
    assert len(list(api.list_repo_commits(rid))) >= 2


def test_private_dataset_rename_keeps_versions_and_old_read_addresses():
    endpoint = os.environ["HF_VERIFY_ENDPOINT"]
    actors = json.loads(Path(os.environ["HF_VERIFY_ACTORS"]).read_text())
    owner, outsider = actors["verify-admin"], actors["verify-outsider"]
    suffix = uuid.uuid4().hex[:10]
    namespace = owner["username"]
    before = f"{namespace}/rename-{suffix}"
    after_name = f"数据集-{suffix}"
    after = f"{namespace}/{after_name}"
    api = HfApi(endpoint=endpoint, token=owner["token"])
    auth = {"Authorization": f"Bearer {owner['token']}"}
    other_auth = {"Authorization": f"Bearer {outsider['token']}"}
    api.create_repo(before, repo_type="dataset", private=True)
    with httpx.Client(base_url=endpoint, timeout=30) as client:
        current = before
        try:
            original = api.upload_file(
                repo_id=before,
                repo_type="dataset",
                path_or_fileobj=b"original",
                path_in_repo="version.txt",
            )
            latest = api.upload_file(
                repo_id=before,
                repo_type="dataset",
                path_or_fileobj=b"latest",
                path_in_repo="version.txt",
            )
            api.create_tag(
                before, repo_type="dataset", tag="first", revision=original.oid
            )
            api.upload_file(
                repo_id=before,
                repo_type="dataset",
                path_or_fileobj=b"other",
                path_in_repo="other.txt",
            )
            client.post(
                "/api/repos/move",
                headers=auth,
                json={"type": "dataset", "fromRepo": before, "toRepo": after},
            ).raise_for_status()
            current = after

            for repo_id in (before, after):
                for revision, content in (
                    (original.oid, b"original"),
                    ("first", b"original"),
                    (latest.oid, b"latest"),
                    ("main", b"latest"),
                ):
                    url = f"/datasets/{repo_id}/resolve/{revision}/version.txt"
                    assert (
                        client.get(url, headers=auth, follow_redirects=True)
                        .raise_for_status()
                        .content
                        == content
                    )
                historical = f"/datasets/{repo_id}/resolve/{original.oid}/version.txt"
                assert client.head(historical, headers=auth).status_code == 200
                for headers in ({}, other_auth):
                    for method in ("GET", "HEAD"):
                        denied = client.request(method, historical, headers=headers)
                        assert denied.status_code == 404
                        if repo_id == before:
                            assert before in denied.headers["X-Error-Message"]

            page = client.get(
                f"/api/datasets/{before}/tree/main", params={"limit": 1}, headers=auth
            ).raise_for_status()
            next_url = str(page.links["next"]["url"])
            assert f"/api/datasets/{quote(after, safe='/')}/tree/main?" in next_url
            following = client.get(next_url, headers=auth).raise_for_status()
            assert {record["path"] for record in page.json() + following.json()} == {
                "version.txt",
                "other.txt",
            }
            paths = client.post(
                f"/api/datasets/{before}/paths-info/{original.oid}",
                data={"paths": "version.txt"},
                headers=auth,
            ).raise_for_status()
            assert [record["path"] for record in paths.json()] == ["version.txt"]

            old_name = before.split("/", 1)[1]
            assert (
                client.post(
                    "/api/repos/create",
                    headers=auth,
                    json={"type": "dataset", "name": old_name},
                ).status_code
                == 409
            )
        finally:
            client.request(
                "DELETE",
                "/api/repos/delete",
                headers=auth,
                json={"type": "dataset", "name": current.split("/", 1)[1]},
            ).raise_for_status()


@pytest.mark.parametrize("filename", ["state.txt", "state.safetensors"])
def test_merge_reset_revert_keep_current_head_and_content_aligned(
    storage_repo, filename
):
    api, rid, c = storage_repo
    original = api.upload_file(
        repo_id=rid,
        path_or_fileobj=b"original",
        path_in_repo=filename,
        commit_message="original",
    )
    api.create_branch(rid, branch="feature")
    api.upload_file(
        repo_id=rid,
        path_or_fileobj=b"feature",
        path_in_repo=filename,
        revision="feature",
        commit_message="feature",
    )
    merged = c.post(f"/api/models/{rid}/merge/feature/into/main", json={})
    assert merged.status_code == 200, merged.text
    assert (
        c.get(f"/{rid}/resolve/main/{filename}", follow_redirects=True).content
        == b"feature"
    )
    restored = c.post(
        f"/api/models/{rid}/branch/main/reset",
        json={"ref": original.oid, "force": True},
    )
    assert restored.status_code == 200, restored.text
    assert (
        c.get(f"/{rid}/resolve/main/{filename}", follow_redirects=True).content
        == b"original"
    )
    assert api.model_info(rid).sha == restored.json()["new_commit_id"]
    reverted = c.post(
        f"/api/models/{rid}/branch/main/revert",
        json={"ref": restored.json()["new_commit_id"]},
    )
    assert reverted.status_code == 200, reverted.text
    assert (
        c.get(f"/{rid}/resolve/main/{filename}", follow_redirects=True).content
        == b"feature"
    )
    assert api.model_info(rid).sha == reverted.json()["new_commit_id"]
    listed = next(
        model for model in api.list_models(author=rid.split("/")[0]) if model.id == rid
    )
    assert listed.sha == reverted.json()["new_commit_id"]
