"""旧数据库升级和跨层依赖约束。"""

import ast
import json
import os
import subprocess
import sys
from pathlib import Path


def test_old_sqlite_role_migration_is_idempotent_and_backs_up(tmp_path):
    path = tmp_path / "old.db"
    script = """
import json
from kohakuhub.db import db,init_db,User,UserOrganization,SchemaMigration,Repository
init_db()
u=User.create(username="old-user",normalized_name="old-user",email="old@example.com",password_hash="x")
o=User.create(username="old-org",normalized_name="old-org",is_org=True)
r=UserOrganization.create(user=u,organization=o,role="member")
repo=Repository.create(repo_type="model",namespace=o.username,name="shared",full_id=o.username+"/shared",owner=u,private=True)
SchemaMigration.delete().execute()
from playhouse.migrate import migrate,SqliteMigrator
migrate(SqliteMigrator(db).drop_column("repository", "created_by_id", legacy=True))
db.execute_sql('ALTER TABLE "user" DROP COLUMN dataset_audio_opus')
init_db()
assert User.get_by_id(u.id).dataset_audio_opus is True
User.update(dataset_audio_opus=False).where(User.id==u.id).execute()
init_db()
assert User.get_by_id(u.id).dataset_audio_opus is False
assert UserOrganization.get_by_id(r.id).role=="write"
assert "created_by_id" in [c.name for c in db.get_columns("repository")]
previous=json.loads(SchemaMigration.get(SchemaMigration.name=="016-hf-roles").previous_values)
assert previous[str(r.id)]=="member"
repo=Repository.get_by_id(repo.id)
assert repo.owner_id==o.id and repo.created_by_id==u.id
u.delete_instance()
assert Repository.get_by_id(repo.id).created_by_id is None
init_db()
print("migration-ok")
"""
    result = subprocess.run(
        [sys.executable, "-c", script],
        env={
            **os.environ,
            "KOHAKU_HUB_DATABASE_URL": f"sqlite:///{path}",
            "KOHAKU_HUB_DB_BACKEND": "sqlite",
        },
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert "migration-ok" in result.stdout
    backups = list(tmp_path.glob("old.db.pre-016-*.bak"))
    assert len(backups) == 1
    assert backups[0].stat().st_mode & 0o777 == 0o600


def test_domain_and_application_do_not_import_http_adapters():
    root = Path(__file__).parents[1] / "src/kohakuhub"
    violations = []
    for area in ["domain", "application", "infrastructure"]:
        for path in (root / area).glob("*.py"):
            for node in ast.walk(ast.parse(path.read_text())):
                names = (
                    [a.name for a in node.names]
                    if isinstance(node, ast.Import)
                    else [node.module or ""] if isinstance(node, ast.ImportFrom) else []
                )
                for name in names:
                    if name.startswith(("kohakuhub.api.", "fastapi", "starlette")) or (
                        area == "domain"
                        and name.startswith(
                            (
                                "peewee",
                                "httpx",
                                "kohakuhub.infrastructure",
                                "kohakuhub.application",
                                "kohakuhub.db",
                            )
                        )
                    ):
                        violations.append(f"{path.name}: {name}")
    assert not violations, violations
