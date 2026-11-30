"""幂等身份迁移；先验证所有角色，再修改 schema 和数据。"""

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from peewee import SqliteDatabase
from playhouse.migrate import migrate, SqliteMigrator, PostgresqlMigrator
from kohakuhub.domain.identity import LEGACY_ROLES, OrganizationRole


def upgrade_audio_preference():
    from kohakuhub.db import db

    sqlite = isinstance(db, SqliteDatabase)
    with db.atomic("IMMEDIATE") if sqlite else db.atomic():
        if not sqlite:
            db.execute_sql("SELECT pg_advisory_xact_lock(%s)", (0x4B48554200000012,))
        columns = {column.name for column in db.get_columns("user")}
        if "dataset_audio_opus" not in columns:
            db.execute_sql(
                'ALTER TABLE "user" ADD COLUMN dataset_audio_opus BOOLEAN NOT NULL DEFAULT TRUE'
            )


def upgrade_identity():
    from kohakuhub.db import (
        CleanupTask,
        Repository,
        SchemaMigration,
        User,
        UserOrganization,
        db,
    )

    valid = {r.value for r in OrganizationRole} | set(LEGACY_ROLES)
    unknown = [
        r.role
        for r in UserOrganization.select(UserOrganization.role).distinct()
        if r.role not in valid
    ]
    if unknown:
        raise RuntimeError(
            "Organization migration blocked: unknown role values; inspect memberships before migrating"
        )
    columns = {c.name for c in db.get_columns("repository")}
    pending = (
        SchemaMigration.get_or_none(SchemaMigration.name == "016-hf-roles") is None
    )
    old_values = {
        str(r.id): r.role for r in UserOrganization.select() if r.role in LEGACY_ROLES
    }
    if isinstance(db, SqliteDatabase) and (
        "created_by_id" not in columns or (pending and old_values)
    ):
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
        destination = Path(str(db.database) + f".pre-016-{stamp}.bak")
        fd = os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(fd)
        with sqlite3.connect(destination) as backup:
            db.connection().backup(backup)
    # PostgreSQL DDL and role updates are transactional. Deployment must keep
    # its normal pg_dump backup; the journal retains original role values.
    if "created_by_id" not in columns:
        migrator = (
            SqliteMigrator(db)
            if isinstance(db, SqliteDatabase)
            else PostgresqlMigrator(db)
        )
        migrate(
            migrator.add_column("repository", "created_by_id", Repository.created_by)
        )
    if "requested_by_id" not in {c.name for c in db.get_columns("cleanuptask")}:
        migrator = (
            SqliteMigrator(db)
            if isinstance(db, SqliteDatabase)
            else PostgresqlMigrator(db)
        )
        migrate(
            migrator.add_column(
                "cleanuptask", "requested_by_id", CleanupTask.requested_by_id
            )
        )
    if SchemaMigration.get_or_none(SchemaMigration.name == "016-hf-roles"):
        return
    with db.atomic():
        previous = {
            str(r.id): r.role
            for r in UserOrganization.select()
            if r.role in LEGACY_ROLES
        }
        for old, new in LEGACY_ROLES.items():
            UserOrganization.update(role=new).where(
                UserOrganization.role == old
            ).execute()
        # Historical owner was the authenticated creator. An organization owner
        # does not identify a person, so ambiguous rows stay NULL (fail closed).
        people = User.select(User.id).where(User.is_org == False)
        Repository.update(created_by=Repository.owner).where(
            Repository.created_by.is_null() & Repository.owner.in_(people)
        ).execute()
        SchemaMigration.create(
            name="016-hf-roles", previous_values=json.dumps(previous)
        )


def upgrade_repository_ownership():
    """组织持有仓库，创建者仅拥有作者身份；删除创建者不能级联删除共享仓库。"""
    from kohakuhub.db import Commit, File, Repository, SchemaMigration, User, db

    marker = "017-organization-repository-owner"
    if SchemaMigration.get_or_none(SchemaMigration.name == marker):
        return
    organizations = list(User.select().where(User.is_org == True))
    affected = [
        repo
        for org in organizations
        for repo in Repository.select().where(
            (Repository.namespace == org.username) & (Repository.owner != org)
        )
    ]
    if affected and isinstance(db, SqliteDatabase):
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
        destination = Path(str(db.database) + f".pre-017-{stamp}.bak")
        fd = os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(fd)
        with sqlite3.connect(destination) as backup:
            db.connection().backup(backup)
    transaction = (
        db.atomic("IMMEDIATE") if isinstance(db, SqliteDatabase) else db.atomic()
    )
    with transaction:
        if not isinstance(db, SqliteDatabase):
            db.execute_sql("SELECT pg_advisory_xact_lock(%s)", (0x4B48554200000011,))
        if SchemaMigration.get_or_none(SchemaMigration.name == marker):
            return
        previous = {}
        for org in organizations:
            for repo in Repository.select().where(
                (Repository.namespace == org.username) & (Repository.owner != org)
            ):
                previous[str(repo.id)] = {
                    "owner": repo.owner_id,
                    "created_by": repo.created_by_id,
                }
                original = repo.owner
                if repo.created_by_id is None and not original.is_org:
                    repo.created_by = original
                repo.owner = org
                repo.save()
                File.update(owner=org).where(File.repository == repo).execute()
                Commit.update(owner=org).where(Commit.repository == repo).execute()
        SchemaMigration.create(name=marker, previous_values=json.dumps(previous))
