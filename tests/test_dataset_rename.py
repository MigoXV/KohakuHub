from contextlib import asynccontextmanager
from uuid import uuid4


def test_dataset_move_preserves_storage_and_reserves_previous_names(client):
    from kohakuhub.db import Repository, User
    from kohakuhub.utils.lakefs import lakefs_repo_name
    from kohakuhub.application.dataset_addresses import resolve_read_path

    ns = "rename" + uuid4().hex[:8]
    owner = User.create(
        username=ns,
        normalized_name=ns,
        email=f"{ns}@example.org",
        password_hash="unused",
    )
    repo = Repository.create(
        repo_type="dataset",
        namespace=ns,
        name="original",
        full_id=f"{ns}/original",
        owner=owner,
        private=True,
    )
    physical = lakefs_repo_name("dataset", repo.full_id)
    headers = {"X-Admin-Token": "test-admin-token"}
    for old, new in (("original", "会议训练集"), ("会议训练集", "会议发言")):
        url = f"{ns}/{new}"
        reply = client.post(
            "/api/repos/move",
            json={"type": "dataset", "fromRepo": f"{ns}/{old}", "toRepo": url},
            headers=headers,
        )
        assert reply.status_code == 200, reply.text
        assert Repository.get_by_id(repo.id).full_id == url
        assert lakefs_repo_name("dataset", url) == physical
        for alias in {"original", old}:
            scope = {
                "method": "GET",
                "path": f"/datasets/{ns}/{alias}/resolve/abc/test.wav",
            }
            resolve_read_path(scope, "/api")
            assert scope["path"] == f"/datasets/{url}/resolve/abc/test.wav"
    scope = {"method": "POST", "path": f"/api/dataset-viewer/{ns}/original/rows"}
    resolve_read_path(scope, "/api")
    assert scope["path"] == f"/api/dataset-viewer/{ns}/会议发言/rows"

    for method, action, expected in (
        ("POST", "paths-info/main", "会议发言"),
        ("GET", "xet-read-token/main", "会议发言"),
        ("GET", "xet-write-token/main", "original"),
        ("POST", "commit/main", "original"),
    ):
        scope = {"method": method, "path": f"/api/datasets/{ns}/original/{action}"}
        resolve_read_path(scope, "/api")
        assert scope["path"] == f"/api/datasets/{ns}/{expected}/{action}"

    for method in ("GET", "HEAD"):
        response = client.request(
            method, f"/datasets/{ns}/original/resolve/main/README.md"
        )
        assert response.status_code == 404
        assert f"{ns}/original" in response.headers["X-Error-Message"]


def test_missing_unicode_dataset_returns_hub_error(client):
    reply = client.get("/api/datasets/unused/不存在的数据集")
    assert reply.status_code == 404
    assert reply.headers["X-Error-Code"] == "RepoNotFound"
    assert "not found" in reply.headers["X-Error-Message"]


def test_create_at_old_name_waits_for_renamed_dataset_cleanup(app, client):
    from kohakuhub.auth.dependencies import get_current_user
    from kohakuhub.db import CleanupTask, User
    from kohakuhub.utils.lakefs import lakefs_repo_name

    namespace = "cleanup-" + uuid4().hex[:8]
    owner = User.create(username=namespace, normalized_name=namespace)
    task = CleanupTask.create(
        task_id=uuid4().hex,
        repo_type="dataset",
        full_id=f"{namespace}/renamed",
        storage_repo=lakefs_repo_name("dataset", f"{namespace}/original"),
        bucket="test",
        state="pending",
    )
    app.dependency_overrides[get_current_user] = lambda: owner
    try:
        response = client.post(
            "/api/repos/create", json={"type": "dataset", "name": "original"}
        )
        assert response.status_code == 409
        assert "cleanup is pending" in response.json()["error"]
    finally:
        app.dependency_overrides.pop(get_current_user)
        task.delete_instance()


def test_delete_retries_if_dataset_storage_changes_while_acquiring_lock(
    client, monkeypatch
):
    from kohakuhub.api.repo.routers import crud
    from kohakuhub.application.dataset_addresses import record_move
    from kohakuhub.db import Repository, User
    from kohakuhub.utils.lakefs import lakefs_repo_name

    namespace = "race-" + uuid4().hex[:8]
    owner = User.create(username=namespace, normalized_name=namespace)
    before = f"{namespace}/original"
    after = f"{namespace}/renamed"
    repo = Repository.create(
        owner=owner,
        repo_type="dataset",
        namespace=namespace,
        name="original",
        full_id=before,
    )
    physical = lakefs_repo_name("dataset", before)

    @asynccontextmanager
    async def rename_before_lock(*args):
        record_move(repo, before, after, physical)
        Repository.update(name="renamed", full_id=after).where(
            Repository.id == repo.id
        ).execute()
        yield

    monkeypatch.setattr(crud, "publication_guard", rename_before_lock)
    response = client.request(
        "DELETE",
        "/api/repos/delete",
        json={"type": "dataset", "name": "renamed", "organization": namespace},
        headers={"X-Admin-Token": "test-admin-token"},
    )
    assert response.status_code == 409
    assert Repository.get_by_id(repo.id).full_id == after
