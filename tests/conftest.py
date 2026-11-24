"""使用临时 SQLite；测试数据不会写入部署实例。"""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest

_data = TemporaryDirectory(prefix="kohaku-tests-")
os.environ["KOHAKU_HUB_DB_BACKEND"] = "postgres" if os.environ.get("KOHAKU_TEST_DATABASE_URL") else "sqlite"
os.environ["KOHAKU_HUB_DATABASE_URL"] = os.environ.get("KOHAKU_TEST_DATABASE_URL", f"sqlite:///{Path(_data.name) / 'hub.db'}")
os.environ["KOHAKU_HUB_LOG_DIR"] = _data.name
os.environ["KOHAKU_HUB_LOG_FORMAT"] = "terminal"
os.environ["KOHAKU_HUB_REQUIRE_EMAIL_VERIFICATION"] = "false"
os.environ["KOHAKU_HUB_INVITATION_ONLY"] = "false"
os.environ["KOHAKU_HUB_ADMIN_SECRET_TOKEN"] = "test-admin-token"


@pytest.fixture(scope="session")
def app():
    from kohakuhub.main import app

    return app


@pytest.fixture
def client(app, monkeypatch):
    from fastapi.testclient import TestClient

    # Static serving and local auth do not require S3. Other integration tests
    # explicitly opt into a real object store instead of silently mocking it.
    monkeypatch.setattr("kohakuhub.main.init_storage", lambda: None)
    with TestClient(app) as client:
        yield client
