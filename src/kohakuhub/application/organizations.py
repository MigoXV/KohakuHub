"""组织成员生命周期。所有管理入口调用同一组规则。"""

from dataclasses import dataclass

from kohakuhub.domain.identity import OrganizationRole, is_admin, organization_role
from kohakuhub.infrastructure.organizations import membership, organization_transaction
from kohakuhub.db import Repository, User, UserOrganization
from kohakuhub.db_operations import create_organization
from kohakuhub.utils.names import normalize_name


@dataclass
class OrganizationError(Exception):
    message: str
    status: int = 400


def require_admin(actor, org):
    row = membership(actor, org)
    if row is None or not is_admin(row.role):
        raise OrganizationError("Organization administrator permission required", 403)
    return row


def create(actor, name, description=None):
    from kohakuhub.domain.names import RESERVED_NAMES
    import re

    if (
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{1,63}", name)
        or normalize_name(name) in RESERVED_NAMES
    ):
        raise OrganizationError("Invalid or reserved organization name")
    with organization_transaction():
        if User.select().where(User.normalized_name == normalize_name(name)).exists():
            raise OrganizationError("Namespace already exists", 409)
        org = create_organization(name, description)
        UserOrganization.create(
            user=actor, organization=org, role=OrganizationRole.ADMIN.value
        )
    return org


def add_member(actor, org, target, role):
    value = organization_role(role)
    with organization_transaction(org):
        require_admin(actor, org)
        if target.is_org:
            raise OrganizationError("An organization cannot be an organization member")
        if membership(target, org):
            raise OrganizationError("User is already a member", 409)
        return UserOrganization.create(user=target, organization=org, role=value.value)


def change_member(actor, org, target, *, role=None, remove=False, self_leave=False):
    with organization_transaction(org):
        if not (self_leave and actor.id == target.id):
            require_admin(actor, org)
        row = membership(target, org)
        if row is None:
            raise OrganizationError("Organization member not found", 404)
        value = None if remove else organization_role(role)
        if is_admin(row.role) and (remove or value != OrganizationRole.ADMIN):
            admins = (
                UserOrganization.select()
                .where(
                    (UserOrganization.organization == org)
                    & (UserOrganization.role == OrganizationRole.ADMIN.value)
                )
                .count()
            )
            if admins <= 1:
                raise OrganizationError(
                    "The last organization administrator cannot leave or be demoted",
                    409,
                )
        if remove:
            row.delete_instance()
        else:
            row.role = value.value
            row.save()


def delete(actor, org):
    with organization_transaction(org):
        require_admin(actor, org)
        if Repository.select().where(Repository.namespace == org.username).exists():
            raise OrganizationError(
                "Delete organization repositories before deleting the organization", 409
            )
        from kohakuhub.db import Invitation

        # Invitations refer to the organization in their JSON parameters.
        import json

        for invite in Invitation.select().where(Invitation.action == "join_org"):
            if json.loads(invite.parameters).get("org_id") == org.id:
                invite.delete_instance()
        org.delete_instance(recursive=True)
