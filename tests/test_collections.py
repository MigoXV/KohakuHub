from uuid import uuid4
from datetime import datetime, timezone

from huggingface_hub.hf_api import Collection as HubCollection


def test_collection_access_reorder_and_rename(app, client):
    from kohakuhub.auth.dependencies import get_current_user, get_optional_user
    from kohakuhub.db import DiscoveryFacet, DiscoveryIndex, Repository, User

    ns = "owner-" + uuid4().hex[:8]
    owner = User.create(username=ns, normalized_name=ns)
    actor = [owner]
    app.dependency_overrides[get_current_user] = lambda: actor[0]
    app.dependency_overrides[get_optional_user] = lambda: actor[0]
    try:
        made = client.post("/api/collections", json={"title": "评测", "private": True})
        assert made.status_code == 200, made.text
        page = "/api/collections/" + HubCollection(**made.json()).slug
        resources = []
        for i in range(3):
            name = f"model-{i}"
            repo = Repository.create(
                owner=owner,
                namespace=ns,
                name=name,
                full_id=f"{ns}/{name}",
                repo_type="model",
                private=i == 1,
            )
            resources.append(repo)
            payload = {"item": {"id": repo.full_id, "type": "model"}}
            response = client.post(page + "/items", json=payload)
            assert response.status_code == 200, response.text
            assert client.post(page + "/items", json=payload).status_code == 409
        indexed = DiscoveryIndex.create(
            repository=resources[2],
            generation="ready",
            ready=True,
            retry_at=datetime.now(timezone.utc),
            size=235146,
        )
        DiscoveryFacet.create(
            repository=indexed, dimension="task", value="image-classification"
        )
        order = response.json()["items"]
        assert client.patch(
            page + "/items/" + order[2]["_id"], json={"position": 0, "note": "最新"}
        ).json()["items"][0]["note"] == {"text": "最新"}
        actor[0] = None
        assert client.get(page).status_code == 404
        assert client.get("/api/collections", params={"owner": ns}).json() == []
        actor[0] = owner
        assert client.patch(page, json={"private": False}).status_code == 200
        resources[0].name = "renamed"
        resources[0].full_id = ns + "/renamed"
        resources[0].save()
        actor[0] = None
        public = client.get(page).json()
        assert [i["id"] for i in public["items"]] == [
            resources[2].full_id,
            resources[0].full_id,
        ]
        assert [i["position"] for i in public["items"]] == [0, 1]
        assert public["itemCount"] == 2 and not public["canWrite"]
        discovery = client.get("/api/discovery/models", params={"search": ns}).json()[
            "items"
        ]
        by_id = {item["id"]: item for item in discovery}
        assert all(item["resource"] == by_id[item["id"]] for item in public["items"])
        assert public["items"][0]["resource"]["size"] == 235146
        assert public["items"][0]["resource"]["metadata"] == {
            "task": ["image-classification"]
        }
        assert (
            client.get("/api/collections", params={"owner": ns}).json()[0]["itemCount"]
            == 2
        )
        actor[0] = owner
        assert client.delete(page + "/items/" + order[0]["_id"]).status_code == 200
        assert client.delete(page).status_code == 200
        assert client.get(page).status_code == 404
    finally:
        app.dependency_overrides.pop(get_current_user)
        app.dependency_overrides.pop(get_optional_user)
        owner.delete_instance()


def test_organization_collection_roles_and_buckets(app, client, monkeypatch):
    from kohakuhub.api.collections import cfg
    from kohakuhub.auth.dependencies import get_current_user, get_optional_user
    from kohakuhub.db import Bucket, User, UserOrganization

    def person(label, org=False):
        name = label + "-" + uuid4().hex[:8]
        return User.create(username=name, normalized_name=name, is_org=org)

    team, creator, reader, peer = (
        person("team", True),
        person("writer"),
        person("reader"),
        person("peer"),
    )
    for member, role in [
        (creator, "contributor"),
        (reader, "read"),
        (peer, "contributor"),
    ]:
        UserOrganization.create(user=member, organization=team, role=role)
    actor = [creator]
    app.dependency_overrides[get_current_user] = lambda: actor[0]
    app.dependency_overrides[get_optional_user] = lambda: actor[0]
    try:
        created = client.post(
            "/api/collections",
            json={"namespace": team.username, "title": "组织素材", "private": True},
        )
        assert created.status_code == 200, created.text
        page = "/api/collections/" + created.json()["slug"]
        bucket = Bucket.create(
            namespace=team.username, name="audio", private=True, owner=team
        )
        item = {"item": {"id": bucket.full_id, "type": "bucket"}}
        monkeypatch.setattr(cfg.xet, "endpoint", "http://storage.test")
        monkeypatch.setattr(cfg.xet, "signing_key", "unit-test")
        assert (
            client.post(page + "/items", json=item).json()["items"][0]["id"]
            == bucket.full_id
        )
        for member in [reader, peer]:
            actor[0] = member
            assert client.get(page).json()["canWrite"] is False
            assert client.patch(page, json={"title": "other"}).status_code == 403
        actor[0] = creator
        monkeypatch.setattr(cfg.xet, "endpoint", "")
        assert client.get(page).json()["itemCount"] == 0
        assert client.post(page + "/items", json=item).status_code == 404
    finally:
        app.dependency_overrides.pop(get_current_user)
        app.dependency_overrides.pop(get_optional_user)
        for user in (team, creator, reader, peer):
            user.delete_instance()
