"""通过真实 HTTP / SQLite 边界验证角色和组织生命周期。"""

import uuid
import pytest


def actor():
    from kohakuhub.db_operations import create_user, create_token
    from kohakuhub.auth.utils import generate_token, hash_token

    name = "actor-" + uuid.uuid4().hex[:10]
    user = create_user(
        name, name + "@example.com", "unused-password-hash", email_verified=True
    )
    token = generate_token()
    create_token(user=user, token_hash=hash_token(token), name="test")
    return user, {"Authorization": "Bearer " + token}


def setup_org(client):
    owner, headers = actor()
    name = "org-" + uuid.uuid4().hex[:10]
    response = client.post(
        "/org/create",
        json={"name": name, "description": "Test organization"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return name, owner, headers


@pytest.mark.parametrize("role", ["no_access", "read", "contributor", "write", "admin"])
def test_role_matrix_and_creator_scope(client, role):
    from kohakuhub.db import Repository, UserOrganization
    from kohakuhub.db_operations import get_organization
    from kohakuhub.auth.permissions import (
        check_repo_read_permission,
        check_repo_write_permission,
        check_repo_delete_permission,
        RepoReadDeniedError,
    )
    from fastapi import HTTPException

    name, owner, headers = setup_org(client)
    member, member_headers = actor()
    response = client.post(
        f"/org/{name}/members",
        json={"username": member.username, "role": role},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    own = Repository.create(
        repo_type="model",
        namespace=name,
        name="own",
        full_id=name + "/own",
        private=True,
        owner=owner,
        created_by=member,
    )
    other = Repository.create(
        repo_type="model",
        namespace=name,
        name="other",
        full_id=name + "/other",
        private=True,
        owner=owner,
        created_by=owner,
    )
    if role == "no_access":
        with pytest.raises(RepoReadDeniedError):
            check_repo_read_permission(own, member)
    else:
        assert check_repo_read_permission(own, member)
    for repo in [own, other]:
        allowed = role in {"write", "admin"} or (
            role == "contributor" and repo.id == own.id
        )
        for policy in [check_repo_write_permission, check_repo_delete_permission]:
            if allowed:
                assert policy(repo, member)
            else:
                with pytest.raises(HTTPException):
                    policy(repo, member)
    response = client.put(
        f"/api/organizations/{name}/settings",
        json={"description": "changed"},
        headers=member_headers,
    )
    assert response.status_code == (200 if role == "admin" else 403)
    response = client.get(f"/api/organizations/{name}/members", headers=headers)
    assert response.status_code == 200
    assert any(
        v["user"] == member.username and v["role"] == role for v in response.json()
    )


def test_membership_lifecycle_last_admin_and_empty_delete(client):
    name, owner, headers = setup_org(client)
    member, member_headers = actor()
    endpoint = f"/api/organizations/{name}/members/{owner.username}/role"
    assert (
        client.put(endpoint, json={"role": "read"}, headers=headers).status_code == 409
    )
    assert client.post(f"/org/{name}/leave", headers=headers).status_code == 409
    assert (
        client.post(
            f"/org/{name}/members",
            json={"username": member.username, "role": "read"},
            headers=headers,
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"/api/organizations/{name}/members/{member.username}/role",
            json={"role": "admin", "resourceGroups": []},
            headers=headers,
        ).status_code
        == 200
    )
    assert client.post(f"/org/{name}/leave", headers=headers).status_code == 200
    assert client.delete(f"/org/{name}", headers=headers).status_code == 403
    assert client.delete(f"/org/{name}", headers=member_headers).status_code == 200
    assert client.get(f"/api/organizations/{name}/overview").status_code == 404


def test_invitation_identity_binding_reuse_and_revocation(client):
    name, owner, headers = setup_org(client)
    member, member_headers = actor()
    outsider, outsider_headers = actor()
    response = client.post(
        f"/api/invitations/org/{name}/create",
        json={"email": member.email, "role": "contributor", "expires_days": 1},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    token = response.json()["token"]
    assert (
        client.post(
            f"/api/invitations/{token}/accept", headers=outsider_headers
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/invitations/{token}/accept", headers=member_headers
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/invitations/{token}/accept", headers=member_headers
        ).status_code
        == 400
    )
    response = client.post(
        f"/api/invitations/org/{name}/create",
        json={"role": "read", "expires_days": 1},
        headers=headers,
    )
    token = response.json()["token"]
    assert (
        client.delete(f"/api/invitations/{token}", headers=headers).status_code == 200
    )
    assert (
        client.post(
            f"/api/invitations/{token}/accept", headers=outsider_headers
        ).status_code
        == 404
    )


def test_role_schema_and_resource_groups_are_not_ignored(client):
    name, owner, headers = setup_org(client)
    endpoint = f"/api/organizations/{name}/members/{owner.username}/role"
    assert (
        client.put(endpoint, json={"role": "root"}, headers=headers).status_code == 422
    )
    assert (
        client.put(
            endpoint,
            json={
                "role": "admin",
                "resourceGroups": [{"id": "a" * 24, "role": "admin"}],
            },
            headers=headers,
        ).status_code
        == 501
    )


def test_namespace_collision_with_person_is_reported(client):
    owner, headers = actor()
    assert (
        client.post(
            "/org/create", json={"name": owner.username}, headers=headers
        ).status_code
        == 409
    )


def test_no_access_cannot_discover_private_metadata_or_quota(client):
    from kohakuhub.db import Repository

    name, owner, headers = setup_org(client)
    member, member_headers = actor()
    assert (
        client.post(
            f"/org/{name}/members",
            json={"username": member.username, "role": "no_access"},
            headers=headers,
        ).status_code
        == 200
    )
    Repository.create(
        repo_type="model",
        namespace=name,
        name="secret",
        full_id=name + "/secret",
        private=True,
        owner=owner,
        created_by=owner,
    )
    response = client.get(
        "/api/models",
        params={"author": name, "fallback": False},
        headers=member_headers,
    )
    assert response.status_code == 200
    assert not response.json()
    assert client.get(f"/api/quota/{name}", headers=member_headers).status_code == 403
    assert (
        client.get(f"/api/quota/{name}/repos", headers=member_headers).status_code
        == 403
    )


def test_concurrent_admin_demotion_keeps_one_admin(client):
    from concurrent.futures import ThreadPoolExecutor
    from kohakuhub.db import UserOrganization

    name, owner, headers = setup_org(client)
    member, member_headers = actor()
    assert (
        client.post(
            f"/org/{name}/members",
            json={"username": member.username, "role": "admin"},
            headers=headers,
        ).status_code
        == 200
    )

    def demote(pair):
        username, identity = pair
        return client.put(
            f"/api/organizations/{name}/members/{username}/role",
            json={"role": "read"},
            headers=identity,
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(
            pool.map(
                demote, [(owner.username, headers), (member.username, member_headers)]
            )
        )
    assert sorted(statuses) == [200, 409]
    from kohakuhub.db_operations import get_organization

    assert (
        UserOrganization.select()
        .where(
            (UserOrganization.organization == get_organization(name))
            & (UserOrganization.role == "admin")
        )
        .count()
        == 1
    )


def test_expired_invitation_cannot_grant_membership(client):
    from datetime import datetime, timedelta, timezone
    from kohakuhub.db import Invitation, UserOrganization
    from kohakuhub.db_operations import get_organization

    name, _, headers = setup_org(client)
    member, member_headers = actor()
    response = client.post(
        f"/api/invitations/org/{name}/create",
        json={"role": "admin", "expires_days": 1},
        headers=headers,
    )
    token = response.json()["token"]
    Invitation.update(expires_at=datetime.now(timezone.utc) - timedelta(days=1)).where(
        Invitation.token == token
    ).execute()
    assert (
        client.post(
            f"/api/invitations/{token}/accept", headers=member_headers
        ).status_code
        == 400
    )
    assert (
        not UserOrganization.select()
        .where(
            (UserOrganization.organization == get_organization(name))
            & (UserOrganization.user == member)
        )
        .exists()
    )


def test_deleting_creator_preserves_organization_repository(client):
    from kohakuhub.db import Repository
    from kohakuhub.db_operations import get_organization, delete_user

    name, _, _ = setup_org(client)
    creator, _ = actor()
    organization = get_organization(name)
    repo = Repository.create(
        repo_type="model",
        namespace=name,
        name="shared",
        full_id=name + "/shared",
        owner=organization,
        created_by=creator,
        private=True,
    )
    delete_user(creator)
    preserved = Repository.get_by_id(repo.id)
    assert preserved.owner_id == organization.id
    assert preserved.created_by_id is None
