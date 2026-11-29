"""组织持久化、约束转换与跨 worker 事务边界。"""

from contextlib import contextmanager

from peewee import IntegrityError, SqliteDatabase

from kohakuhub.db import User, UserOrganization, db


class OrganizationConflict(Exception):
    pass


@contextmanager
def organization_transaction(org=None):
    transaction = (
        db.atomic("IMMEDIATE") if isinstance(db, SqliteDatabase) else db.atomic()
    )
    try:
        with transaction:
            if org is not None and not isinstance(db, SqliteDatabase):
                User.select().where(User.id == org.id).for_update().get()
            yield
    except IntegrityError as exc:
        # Only expected unique conflicts become domain conflicts. Other database
        # failures remain distinguishable and are not falsely reported as 409.
        code = (
            getattr(exc, "sqlstate", None)
            or getattr(getattr(exc, "orig", None), "pgcode", None)
            or getattr(exc.__context__, "pgcode", None)
        )
        if (
            "UNIQUE constraint failed" in str(exc)
            or code == "23505"
            or getattr(exc, "pgcode", None) == "23505"
        ):
            raise OrganizationConflict(
                "Organization or membership already exists"
            ) from exc
        raise


def membership(actor, org):
    if actor is None:
        return None
    return UserOrganization.get_or_none(
        (UserOrganization.user == actor) & (UserOrganization.organization == org)
    )
