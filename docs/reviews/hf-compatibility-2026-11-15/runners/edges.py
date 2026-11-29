import json
import os
import sys
import uuid
from pathlib import Path

import httpx
from huggingface_hub import HfApi, snapshot_download

from hf_mock.security import SAFE_HEADERS, Redactor

ROOT = Path(os.environ["HF_AUDIT_OUTPUT"])
ROOT.mkdir(parents=True, exist_ok=True)
service, typ = sys.argv[1:3]
token = os.environ["HF_AUDIT_TOKEN"]
endpoint = os.environ["HF_AUDIT_ENDPOINT"].rstrip("/")
redact = Redactor([token])
SAFE_HEADERS.add("x-error-message")
api = HfApi(endpoint=endpoint, token=token)
c = httpx.Client(base_url=endpoint, timeout=40, headers={"Authorization": "Bearer " + token})
results = []


def probe(name, fn):
    try:
        data = fn()
        v = {"name": name, "ok": True, "data": data}
    except Exception as e:
        v = {"name": name, "ok": False, "error_type": type(e).__name__, "error": str(e)[:1500]}
    results.append(redact.clean(v))
    (ROOT / f"{service}-{typ}-edges.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2)
    )
    print(name, "ok" if v["ok"] else v["error_type"], flush=True)
    return v


def raw(method, path, **kwargs):
    r = c.request(method, path, **kwargs)
    try:
        body = r.json()
    except Exception:
        body = r.text[:300]
    return {"status": r.status_code, "headers": redact.headers(r.headers), "body": body}


user = api.whoami()["name"]
repo = user + "/hf-audit-private-" + uuid.uuid4().hex[:12]
prefix = f"/api/{typ}s/{repo}"
web = "" if typ == "model" else f"/{typ}s"
try:
    probe("create_private_sdk", lambda: str(api.create_repo(repo, repo_type=typ, private=True)))
    probe("private_info", lambda: {"private": api.repo_info(repo, repo_type=typ).private})
    probe("private_anon", lambda: raw("GET", prefix, headers={"Authorization": ""}))
    probe(
        "upload_private",
        lambda: str(
            api.upload_file(
                repo_id=repo,
                repo_type=typ,
                path_in_repo="fixture.txt",
                path_or_fileobj=b"private fixture\n",
            )
        ),
    )
    probe(
        "private_file_anon",
        lambda: raw(
            "GET",
            f"{web}/{repo}/resolve/main/fixture.txt",
            headers={"Authorization": ""},
            follow_redirects=True,
        ),
    )
    probe("native_private_update", lambda: raw("PUT", prefix + "/settings", json={"private": True}))
    probe("native_private_anon", lambda: raw("GET", prefix, headers={"Authorization": ""}))
    probe("missing_revision_error", lambda: raw("GET", prefix + "/revision/no-such-rev"))
    probe("missing_file_error", lambda: raw("GET", f"{web}/{repo}/resolve/main/absent.txt"))
    probe("history_raw", lambda: raw("GET", prefix + "/commits/main"))
    probe(
        "tag_setup",
        lambda: (
            api.create_tag(repo, repo_type=typ, tag="audit-tag")
            if service == "official"
            else raw("POST", prefix + "/tag", json={"tag": "audit-tag"})
        ),
    )
    probe("tag_head", lambda: raw("HEAD", f"{web}/{repo}/resolve/audit-tag/fixture.txt"))
    probe(
        "sha_identity",
        lambda: {
            "default": api.repo_info(repo, repo_type=typ).sha,
            "revision": api.repo_info(repo, repo_type=typ, revision="main").sha,
            "head": c.head(f"{web}/{repo}/resolve/main/fixture.txt").headers.get("x-repo-commit"),
        },
    )
    probe(
        "snapshot_download",
        lambda: [
            str(p.relative_to(root))
            for root in [
                Path(
                    snapshot_download(
                        repo,
                        repo_type=typ,
                        endpoint=endpoint,
                        token=token,
                        cache_dir=ROOT / f"snapshot-{service}-{typ}",
                        allow_patterns="fixture.txt",
                    )
                )
            ]
            for p in root.rglob("*")
            if p.is_file()
        ],
    )
    for encoding, content, name in [
        ("utf-8", "plain text content\n", "utf8.txt"),
        ("base64-garbage", "YQ==", "garbage.txt"),
    ]:
        payload = [
            {"key": "header", "value": {"summary": "encoding contract"}},
            {"key": "file", "value": {"path": name, "content": content, "encoding": encoding}},
        ]
        probe(
            "commit_encoding_" + encoding,
            lambda payload=payload: raw(
                "POST",
                prefix + "/commit/main",
                content="\n".join(map(json.dumps, payload)),
                headers={"Content-Type": "application/x-ndjson"},
            ),
        )
    for suffix in ["refs", "auth-check", "treesize/main", "discussions", "lfs-files"]:
        probe(
            "api_" + suffix.replace("/", "_"),
            lambda suffix=suffix: raw("GET", prefix + "/" + suffix),
        )
    probe(
        "invalid_token_public_restore",
        lambda: raw("PUT", prefix + "/settings", json={"private": False}),
    )
    probe(
        "invalid_token_public_read",
        lambda: raw("GET", prefix, headers={"Authorization": "Bearer hf_invalid_audit_token"}),
    )
finally:
    probe("cleanup", lambda: (api.delete_repo(repo, repo_type=typ), "deleted")[1])
    probe("verify_deleted", lambda: raw("GET", prefix))

repo = user + "/hf-audit-create-body-" + uuid.uuid4().hex[:12]
prefix = f"/api/{typ}s/{repo}"
try:
    probe(
        "create_initial_files",
        lambda: raw(
            "POST",
            "/api/repos/create",
            json={
                "type": typ,
                "name": repo.split("/")[1],
                "organization": user,
                "visibility": "private",
                "files": [
                    {"path": "README.md", "content": "# audit fixture\n", "encoding": "utf-8"}
                ],
            },
        ),
    )
    probe("created_files", lambda: api.list_repo_files(repo, repo_type=typ))
    probe("created_private", lambda: {"private": api.repo_info(repo, repo_type=typ).private})
finally:
    probe("initial_files_cleanup", lambda: (api.delete_repo(repo, repo_type=typ), "deleted")[1])
c.close()
