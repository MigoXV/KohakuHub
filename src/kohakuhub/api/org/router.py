"""组织 HTTP 适配；生命周期和权限属于 application.organizations。"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from kohakuhub.application import organizations as service
from kohakuhub.auth.dependencies import get_current_user, get_optional_user
from kohakuhub.db import Repository, User, UserOrganization
from kohakuhub.db_operations import get_organization, get_user_by_username
from kohakuhub.domain.identity import (
    OrganizationRole,
    organization_role,
    is_admin,
    may_read_private,
)
from kohakuhub.infrastructure.organizations import membership

router = APIRouter()
hf_router = APIRouter(prefix="/organizations", tags=["organizations"])


def organization(name):
    org = get_organization(name)
    if org is None:
        raise service.OrganizationError("Organization not found", 404)
    return org


def person(name):
    actor = get_user_by_username(name)
    if actor is None or actor.is_org:
        raise service.OrganizationError("User not found", 404)
    return actor


def describe(org, actor=None):
    row = membership(actor, org)
    rows = Repository.select().where(Repository.namespace == org.username)
    if not row or not may_read_private(row.role):
        rows = rows.where(Repository.private == False)
    counts = {
        kind: rows.where(Repository.repo_type == kind).count()
        for kind in ("model", "dataset", "space")
    }
    return {
        "_id": str(org.id),
        "name": org.username,
        "fullname": org.full_name or org.username,
        "description": org.description or "",
        "bio": org.bio or "",
        "website": org.website or "",
        "created_at": org.created_at.isoformat(),
        "avatarUrl": f"/api/organizations/{org.username}/avatar",
        "numModels": counts["model"],
        "numDatasets": counts["dataset"],
        "numSpaces": counts["space"],
        "numUsers": UserOrganization.select()
        .where(UserOrganization.organization == org)
        .count(),
        "role": organization_role(row.role).value if row else None,
        "capabilities": {
            "manage": bool(row and is_admin(row.role)),
            "resource_groups": False,
        },
        "_source": "local",
        "models_count": counts["model"],
        "datasets_count": counts["dataset"],
        "spaces_count": counts["space"],
    }


class CreateOrganizationPayload(BaseModel):
    name: str = Field(min_length=2, max_length=64)
    description: str | None = None


class AddMemberPayload(BaseModel):
    username: str
    role: OrganizationRole = OrganizationRole.READ


class UpdateMemberRolePayload(BaseModel):
    role: OrganizationRole
    resourceGroups: list[dict] = Field(default_factory=list)


class OrganizationCapabilities(BaseModel):
    manage: bool
    resource_groups: bool = False


class OrganizationOverview(BaseModel):
    name: str
    fullname: str
    description: str
    bio: str
    website: str
    created_at: str
    avatarUrl: str
    numModels: int
    numDatasets: int
    numSpaces: int
    numUsers: int
    role: OrganizationRole | None = None
    capabilities: OrganizationCapabilities


class OrganizationMember(BaseModel):
    user: str
    username: str
    fullname: str
    avatarUrl: str
    role: OrganizationRole | None = None


@router.post("/create")
async def create_organization_endpoint(
    payload: CreateOrganizationPayload, user=Depends(get_current_user)
):
    org = service.create(user, payload.name, payload.description)
    return {"success": True, "name": org.username}


@hf_router.get("")
@router.get("")
async def list_organizations(
    search: str = "",
    limit: int = Query(50, ge=1, le=100),
    user=Depends(get_optional_user),
):
    rows = User.select().where(User.is_org == True)
    if search:
        rows = rows.where(User.username.contains(search))
    return {
        "organizations": [
            describe(org, user) for org in rows.order_by(User.username).limit(limit)
        ]
    }


@router.get("/users/{username}/orgs")
async def list_user_organizations_endpoint(username: str):
    actor = person(username)
    return {
        "organizations": [
            {
                "name": row.organization.username,
                "description": row.organization.description,
                "role": organization_role(row.role).value,
            }
            for row in UserOrganization.select().where(UserOrganization.user == actor)
        ]
    }


@hf_router.get("/{org_name}/overview", response_model=OrganizationOverview)
@router.get("/{org_name}")
async def get_organization_info(org_name: str, user=Depends(get_optional_user)):
    return describe(organization(org_name), user)


@router.post("/{org_name}/members")
async def add_member(
    org_name: str, payload: AddMemberPayload, current_user=Depends(get_current_user)
):
    service.add_member(
        current_user, organization(org_name), person(payload.username), payload.role
    )
    return {"success": True}


@router.put("/{org_name}/members/{username}")
@hf_router.put("/{org_name}/members/{username}/role")
async def update_member_role_endpoint(
    org_name: str,
    username: str,
    payload: UpdateMemberRolePayload,
    current_user=Depends(get_current_user),
):
    if payload.resourceGroups:
        raise HTTPException(
            501,
            detail={"error": "Resource Groups are not implemented"},
            headers={"X-Error-Code": "NotImplemented"},
        )
    service.change_member(
        current_user, organization(org_name), person(username), role=payload.role
    )
    return {"success": True}


@router.delete("/{org_name}/members/{username}")
async def remove_member_endpoint(
    org_name: str, username: str, current_user=Depends(get_current_user)
):
    service.change_member(
        current_user, organization(org_name), person(username), remove=True
    )
    return {"success": True}


@router.post("/{org_name}/leave")
async def leave_organization(org_name: str, current_user=Depends(get_current_user)):
    service.change_member(
        current_user, organization(org_name), current_user, remove=True, self_leave=True
    )
    return {"success": True}


@router.delete("/{org_name}")
async def delete_organization_endpoint(
    org_name: str, current_user=Depends(get_current_user)
):
    service.delete(current_user, organization(org_name))
    return {"success": True}


def member_rows(org, actor):
    viewer = membership(actor, org)
    return [
        {
            "_id": str(row.user_id),
            "type": "user",
            "user": row.user.username,
            "username": row.user.username,
            "fullname": row.user.full_name or row.user.username,
            "avatarUrl": f"/api/users/{row.user.username}/avatar",
            **(
                {"role": organization_role(row.role).value}
                if viewer and (is_admin(viewer.role) or row.user_id == actor.id)
                else {}
            ),
        }
        for row in UserOrganization.select().where(UserOrganization.organization == org)
    ]


@router.get("/{org_name}/members")
async def list_organization_members_endpoint(
    org_name: str, user=Depends(get_optional_user)
):
    return {"members": member_rows(organization(org_name), user)}


@hf_router.get("/{org_name}/members", response_model=list[OrganizationMember])
async def hf_members(org_name: str, user=Depends(get_optional_user)):
    return member_rows(organization(org_name), user)
