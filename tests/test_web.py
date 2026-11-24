"""验证统一托管后的路由边界、缓存和认证会话。"""

from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi import FastAPI

from kohakuhub.web.frontend import WEB_DIST_DIR, configure_frontend


@pytest.mark.parametrize(
    "path",
    [
        "/",
        "/login",
        "/docs",
        "/docs/getting-started",
        "/admin/login",
        "/admin/users",
        "/models/alice/demo/blob/main/file.py",
    ],
)
def test_browser_navigation(client, path):
    response = client.get(path, headers={"Accept": "text/html"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert response.headers["cache-control"] == "no-cache"
    entry = "admin/index.html" if path.startswith("/admin") else "index.html"
    assert response.content == (WEB_DIST_DIR / entry).read_bytes()


@pytest.mark.parametrize("accept", ["application/json", "text/html"])
@pytest.mark.parametrize(
    "path",
    [
        "/api/missing",
        "/admin/api/missing",
        "/org/missing/route",
        "/reconstructions/missing/route",
        "/alice/demo.git/missing",
        "/assets/missing.js",
        "/images/missing.svg",
        "/documentation/missing.md",
    ],
)
def test_unknown_api_and_static_resources_do_not_become_spa(client, accept, path):
    response = client.get(path, headers={"Accept": accept})
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")


def test_health_and_openapi_keep_backend_behavior(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/api/docs").status_code == 200
    schema = client.get("/openapi.json").json()
    assert "/api/auth/login" in schema["paths"]
    assert "/{path:path}" not in schema["paths"]


def test_assets_support_head_etag_and_ranges(client):
    asset = next((WEB_DIST_DIR / "assets").glob("*.js"))
    url = f"/assets/{asset.name}"
    response = client.get(url)
    assert response.status_code == 200
    assert response.content == asset.read_bytes()
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    head = client.head(url)
    assert head.status_code == 200 and head.content == b""
    assert head.headers["content-length"] == str(asset.stat().st_size)
    assert (
        client.get(url, headers={"If-None-Match": response.headers["etag"]}).status_code
        == 304
    )
    partial = client.get(url, headers={"Range": "bytes=0-15"})
    assert partial.status_code == 206 and partial.content == response.content[:16]


def test_missing_build_fails_before_server_starts(tmp_path):
    with pytest.raises(RuntimeError, match="pnpm --dir src/web run build"):
        configure_frontend(FastAPI(), tmp_path)


def test_auth_session_survives_page_requests(client):
    import uuid

    name = f"web-{uuid.uuid4().hex[:10]}"
    password = "Testing-React-123"
    response = client.post(
        "/api/auth/register",
        json={"username": name, "email": f"{name}@example.com", "password": password},
    )
    assert response.status_code in (200, 201), response.text
    response = client.post(
        "/api/auth/login", json={"username": name, "password": password}
    )
    assert response.status_code == 200, response.text
    assert client.get("/api/auth/me").json()["username"] == name
    assert client.get("/settings", headers={"Accept": "text/html"}).status_code == 200
    assert client.get("/api/auth/me").json()["username"] == name
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_repeated_concurrent_static_and_api_requests(client):
    paths = ["/health", "/", "/admin/login", "/api/missing"] * 50

    def get(path):
        response = client.get(path, headers={"Accept": "text/html"})
        assert response.status_code == (404 if path == "/api/missing" else 200)

    with ThreadPoolExecutor(max_workers=12) as pool:
        list(pool.map(get, paths))


def test_hf_errors_have_flat_error_text_and_auth_keeps_its_contract(client):
    invalid = client.get("/api/whoami-v2", headers={"Authorization": "Bearer invalid"})
    assert invalid.status_code == 401 and invalid.json()["error"]
    assert "detail" not in invalid.json()
    auth = client.get("/api/auth/me")
    assert auth.status_code == 401 and auth.json()["detail"]
