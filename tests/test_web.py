"""验证 API 独立启动后的路由边界和认证会话。"""

from concurrent.futures import ThreadPoolExecutor

import pytest


@pytest.mark.parametrize(
    "path", ["/", "/login", "/admin/users", "/assets/missing.js", "/api/missing"]
)
def test_api_routes_do_not_serve_browser_assets(client, path):
    response = client.get(path, headers={"Accept": "text/html"})
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")


def test_health_and_openapi_keep_backend_behavior(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/api/docs").status_code == 200
    schema = client.get("/openapi.json").json()
    assert "/api/auth/login" in schema["paths"]
    assert "/{path:path}" not in schema["paths"]


def test_auth_session_survives_unmatched_requests(client):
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
    assert client.get("/settings", headers={"Accept": "text/html"}).status_code == 404
    assert client.get("/api/auth/me").json()["username"] == name
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_dataset_audio_preference_persists_across_sessions(client):
    import uuid

    name = f"audio-{uuid.uuid4().hex[:10]}"
    credentials = {"username": name, "password": "Testing-React-123"}
    assert client.post(
        "/api/auth/register", json={**credentials, "email": f"{name}@example.com"}
    ).is_success
    assert client.post("/api/auth/login", json=credentials).is_success
    assert client.get("/api/auth/me").json()["dataset_audio_opus"] is True
    url = f"/api/users/{name}/settings"
    assert client.put(url, json={"dataset_audio_opus": "false"}).status_code == 422
    assert client.put(url, json={"dataset_audio_opus": False}).is_success
    assert client.put(url, json={"bio": "Updated profile"}).is_success
    assert client.post("/api/auth/logout").is_success
    assert client.post("/api/auth/login", json=credentials).is_success
    assert client.get("/api/whoami-v2").json()["datasetAudioOpus"] is False


def test_repeated_concurrent_api_requests(client):
    paths = ["/health", "/api/missing"] * 100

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
