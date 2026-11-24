"""组织角色的唯一权威；边界适配允许读取旧数据库角色。"""

from enum import Enum


class OrganizationRole(str, Enum):
    NO_ACCESS = "no_access"
    READ = "read"
    CONTRIBUTOR = "contributor"
    WRITE = "write"
    ADMIN = "admin"


LEGACY_ROLES = {"visitor": "read", "member": "write", "super-admin": "admin"}


def organization_role(value: str | OrganizationRole) -> OrganizationRole:
    return OrganizationRole(LEGACY_ROLES.get(value, value))


def is_admin(role: str | None) -> bool:
    try:
        return organization_role(role) == OrganizationRole.ADMIN
    except (ValueError, TypeError):
        return False


def may_read_private(role: str | None) -> bool:
    try:
        return organization_role(role) != OrganizationRole.NO_ACCESS
    except (ValueError, TypeError):
        return False


def may_create_repository(role: str | None) -> bool:
    try:
        return organization_role(role) in {
            OrganizationRole.CONTRIBUTOR,
            OrganizationRole.WRITE,
            OrganizationRole.ADMIN,
        }
    except (ValueError, TypeError):
        return False


def may_write_repository(role: str | None, *, created_by_actor: bool = False) -> bool:
    try:
        normalized = organization_role(role)
        return normalized in {OrganizationRole.WRITE, OrganizationRole.ADMIN} or (
            normalized == OrganizationRole.CONTRIBUTOR and created_by_actor
        )
    except (ValueError, TypeError):
        return False
