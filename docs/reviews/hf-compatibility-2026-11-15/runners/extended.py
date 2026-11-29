"""Run against a single endpoint, writing only a unique, disposable audit repo.

Usage (from hf-mock): poetry run python extended.py official|target model|dataset
Set HF_AUDIT_ENDPOINT, HF_AUDIT_TOKEN and HF_AUDIT_OUTPUT in the environment.
Each invocation creates and deletes one uniquely named test repository.
"""

import os

os.environ["HF_HUB_DISABLE_XET"] = "1"
os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import base64
import hashlib
import json
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit

import httpx
import huggingface_hub as hub
from huggingface_hub import HfApi, hf_hub_download

from hf_mock.security import SAFE_HEADERS, Redactor

SAFE_HEADERS.add("x-error-message")

ROOT = Path(os.environ["HF_AUDIT_OUTPUT"])
ROOT.mkdir(parents=True, exist_ok=True)
service, typ = sys.argv[1:3]
token = os.environ["HF_AUDIT_TOKEN"]
endpoint = os.environ["HF_AUDIT_ENDPOINT"].rstrip("/")
redact = Redactor([token])
active = []


def request_hook(req):
    p = urlsplit(str(req.url))
    query = urlencode(
        [
            (k, v)
            for k, v in parse_qsl(p.query)
            if k.lower()
            in {
                "create_pr",
                "sort",
                "direction",
                "author",
                "search",
                "limit",
                "expand",
                "recursive",
                "blobs",
                "revision",
                "service",
            }
        ]
    )
    trace = {"method": req.method, "path": unquote(p.path), "query": query}
    if req.method in {"POST", "PUT", "DELETE", "PATCH"} and p.netloc == urlsplit(endpoint).netloc:
        try:
            body = req.read().decode()
            trace["body"] = body if len(body) < 6000 else body[:500] + " [TRUNCATED]"
        except Exception:
            trace["body"] = "[binary or streaming]"
    req.extensions["audit_trace"] = trace
    active.append(trace)


def response_hook(resp):
    trace = resp.request.extensions.get("audit_trace", {})
    trace["status"] = resp.status_code
    trace["headers"] = redact.headers(resp.headers)


def factory():
    return httpx.Client(
        timeout=40,
        follow_redirects=True,
        event_hooks={"request": [request_hook], "response": [response_hook]},
    )


hub.set_client_factory(factory)
api = HfApi(endpoint=endpoint, token=token)
client = httpx.Client(
    base_url=endpoint,
    timeout=40,
    headers={"Authorization": "Bearer " + token},
    event_hooks={"request": [request_hook], "response": [response_hook]},
)
results = []


def normal(v):
    if isinstance(v, bytes):
        return {
            "bytes": len(v),
            "sha256": hashlib.sha256(v).hexdigest(),
            "text": v.decode(errors="replace")[:250],
        }
    if v is None or isinstance(v, (str, int, float, bool)):
        return v
    if isinstance(v, dict):
        return {str(k): normal(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [normal(x) for x in v]
    if hasattr(v, "__dict__"):
        return normal(vars(v))
    return str(v)


def probe(name, fn):
    active.clear()
    start = time.monotonic()
    try:
        data = normal(fn())
        result = {"name": name, "ok": True, "data": data}
    except Exception as e:
        result = {"name": name, "ok": False, "error_type": type(e).__name__, "error": str(e)[:2000]}
    result["duration_ms"] = round((time.monotonic() - start) * 1000)
    result["trace"] = list(active)
    if name == "whoami" and isinstance(result.get("data"), dict):
        result["data"] = {k: result["data"][k] for k in ["type", "name"] if k in result["data"]}
    result = redact.clean(result)
    results.append(result)
    (ROOT / f"{service}-{typ}-extended.json").write_text(
        json.dumps(
            {
                "service": service,
                "endpoint": endpoint,
                "sdk": hub.__version__,
                "repo_type": typ,
                "repo_id": globals().get("repo"),
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "results": results,
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    print(name, "ok" if result["ok"] else result.get("error_type"), flush=True)
    return result


def raw(method, path, **kwargs):
    r = client.request(method, path, **kwargs)
    try:
        body = r.json()
    except Exception:
        body = normal(r.content)
    return {"status": r.status_code, "headers": redact.headers(r.headers), "body": body}


def info(rev=None):
    v = api.repo_info(repo, repo_type=typ, revision=rev, files_metadata=True)
    return {
        "id": v.id,
        "sha": v.sha,
        "private": v.private,
        "gated": v.gated,
        "siblings": normal(v.siblings),
        "last_modified": str(v.last_modified),
    }


def download(path, rev="main", cache="default"):
    p = hf_hub_download(
        repo,
        path,
        repo_type=typ,
        revision=rev,
        endpoint=endpoint,
        token=token,
        cache_dir=ROOT / f"cache-{service}-{typ}-{cache}",
    )
    return normal(Path(p).read_bytes())


def upload(path, content, rev="main", **kwargs):
    return api.upload_file(
        repo_id=repo,
        repo_type=typ,
        path_in_repo=path,
        path_or_fileobj=content,
        revision=rev,
        **kwargs,
    )


who = probe("whoami", api.whoami)
if not who["ok"]:
    raise SystemExit("Identity unavailable")
repo = who["data"]["name"] + "/hf-audit-" + uuid.uuid4().hex[:16]
prefix = f"/api/{typ}s/{repo}"
webprefix = "" if typ == "model" else f"/{typ}s"


def resolve(path, rev="main"):
    return f"{webprefix}/{repo}/resolve/{rev}/{path}"


created = probe("create_repo", lambda: api.create_repo(repo, repo_type=typ, private=False))
if not created["ok"]:
    raise SystemExit("Temporary repo could not be created")
try:
    probe("duplicate_create_exist_ok", lambda: api.create_repo(repo, repo_type=typ, exist_ok=True))
    first = probe("upload_regular", lambda: upload("fixture.txt", b"main-original\n"))
    sha = info()["sha"]
    probe("upload_nested_unicode", lambda: upload("nested/说明.txt", "兼容性样本\n".encode()))
    probe("upload_lfs", lambda: upload("weights.bin", bytes(range(256)) * 4))
    probe("info_default", lambda: info())
    probe("info_main", lambda: info("main"))
    probe("info_commit", lambda: info(sha))
    probe("files_default", lambda: api.list_repo_files(repo, repo_type=typ))
    probe("files_main", lambda: api.list_repo_files(repo, repo_type=typ, revision="main"))
    probe("tree_recursive", lambda: list(api.list_repo_tree(repo, repo_type=typ, recursive=True)))
    probe(
        "tree_expanded",
        lambda: list(api.list_repo_tree(repo, repo_type=typ, recursive=True, expand=True)),
    )
    probe(
        "paths_info_expanded",
        lambda: api.get_paths_info(repo, ["fixture.txt", "nested"], repo_type=typ, expand=True),
    )
    probe("refs_sdk", lambda: api.list_repo_refs(repo, repo_type=typ))
    probe("history_sdk", lambda: api.list_repo_commits(repo, repo_type=typ))
    probe(
        "list_search_absent",
        lambda: raw(
            "GET",
            f"/api/{typ}s",
            params={
                "author": repo.split("/")[0],
                "search": "hf-audit-no-match-" + uuid.uuid4().hex,
                "limit": 5,
            },
        ),
    )
    probe(
        "list_sort_lastModified",
        lambda: raw(
            "GET",
            f"/api/{typ}s",
            params={
                "author": repo.split("/")[0],
                "sort": "lastModified",
                "direction": -1,
                "limit": 2,
            },
        ),
    )
    for label, path in [
        ("missing_file", resolve("missing.txt")),
        ("missing_revision", resolve("fixture.txt", "no-such-revision")),
        ("missing_repository", f"{webprefix}/hf-audit-nonexistent/absent/resolve/main/file.txt"),
    ]:
        probe(label, lambda path=path: raw("GET", path))
    probe("download_regular", lambda: download("fixture.txt"))
    probe("download_nested_unicode", lambda: download("nested/说明.txt"))
    probe("download_lfs", lambda: download("weights.bin"))
    probe(
        "range_lfs",
        lambda: raw(
            "GET", resolve("weights.bin"), headers={"Range": "bytes=0-15"}, follow_redirects=True
        ),
    )
    probe(
        "create_branch_sdk", lambda: api.create_branch(repo, repo_type=typ, branch="audit-branch")
    )
    if service == "target":
        probe(
            "create_branch_native",
            lambda: raw(
                "POST", prefix + "/branch", json={"branch": "audit-branch", "revision": "main"}
            ),
        )
    probe(
        "branch_from_commit_sdk",
        lambda: api.create_branch(repo, repo_type=typ, branch="audit-from-commit", revision=sha),
    )
    if service == "target":
        probe(
            "branch_from_commit_native",
            lambda: raw(
                "POST", prefix + "/branch", json={"branch": "audit-from-commit", "revision": sha}
            ),
        )
    probe(
        "create_tag_sdk",
        lambda: api.create_tag(
            repo, repo_type=typ, tag="audit-v1", tag_message="compatibility test"
        ),
    )
    if service == "target":
        probe(
            "create_tag_native",
            lambda: raw(
                "POST",
                prefix + "/tag",
                json={"tag": "audit-v1", "revision": "main", "message": "compatibility test"},
            ),
        )
    probe("tag_info", lambda: info("audit-v1"))
    probe("tag_download", lambda: download("fixture.txt", "audit-v1"))
    probe("branch_overwrite", lambda: upload("fixture.txt", b"branch-updated\n", "audit-branch"))
    probe("main_head_after_branch", lambda: raw("HEAD", resolve("fixture.txt")))
    probe("branch_head_after_branch", lambda: raw("HEAD", resolve("fixture.txt", "audit-branch")))
    probe(
        "main_raw_after_branch", lambda: raw("GET", resolve("fixture.txt"), follow_redirects=True)
    )
    probe(
        "branch_raw_after_branch",
        lambda: raw("GET", resolve("fixture.txt", "audit-branch"), follow_redirects=True),
    )
    probe("shared_cache_main", lambda: download("fixture.txt", cache="shared"))
    probe("shared_cache_branch", lambda: download("fixture.txt", "audit-branch", cache="shared"))
    probe("main_upload_branch_bytes", lambda: upload("fixture.txt", b"branch-updated\n"))
    probe(
        "main_after_upload_branch_bytes",
        lambda: raw("GET", resolve("fixture.txt"), follow_redirects=True),
    )
    probe("old_commit_head", lambda: raw("HEAD", resolve("fixture.txt", sha)))
    probe("old_commit_download", lambda: download("fixture.txt", sha, cache="old-commit"))
    probe(
        "parent_commit_stale",
        lambda: upload("stale-parent.txt", b"stale parent test\n", parent_commit=sha),
    )
    probe(
        "stale_parent_file", lambda: raw("GET", resolve("stale-parent.txt"), follow_redirects=True)
    )
    probe("create_pr", lambda: upload("pr-only.txt", b"pull request test\n", create_pr=True))
    probe("main_after_pr", lambda: raw("GET", resolve("pr-only.txt"), follow_redirects=True))
    probe(
        "settings_private_sdk", lambda: api.update_repo_settings(repo, repo_type=typ, private=True)
    )
    probe("private_after_sdk", lambda: info())
    probe("private_anonymous", lambda: raw("GET", prefix, headers={"Authorization": ""}))
    probe(
        "settings_restore_public",
        lambda: api.update_repo_settings(repo, repo_type=typ, private=False),
    )
    probe("gated_manual_sdk", lambda: api.update_repo_settings(repo, repo_type=typ, gated="manual"))
    probe("gated_after_sdk", lambda: info())
    probe("gated_disable_sdk", lambda: api.update_repo_settings(repo, repo_type=typ, gated=False))
    payload = [
        {"key": "header", "value": {"summary": "atomic failure check", "description": ""}},
        {
            "key": "file",
            "value": {
                "path": "atomic-leak.txt",
                "content": base64.b64encode(b"must not survive failed commit\n").decode(),
                "encoding": "base64",
            },
        },
        {
            "key": "file",
            "value": {"path": "invalid.txt", "content": "x", "encoding": "unsupported"},
        },
    ]
    probe(
        "commit_invalid_second_operation",
        lambda: raw(
            "POST",
            prefix + "/commit/main",
            content="\n".join(map(json.dumps, payload)),
            headers={"Content-Type": "application/x-ndjson"},
        ),
    )
    probe(
        "after_failed_commit_read",
        lambda: raw("GET", resolve("atomic-leak.txt"), follow_redirects=True),
    )
    probe("next_successful_commit", lambda: upload("after-failure.txt", b"next valid commit\n"))
    probe(
        "after_next_commit_read",
        lambda: raw("GET", resolve("atomic-leak.txt"), follow_redirects=True),
    )
    probe(
        "delete_file_sdk", lambda: api.delete_file("nested/说明.txt", repo_id=repo, repo_type=typ)
    )
    probe("deleted_file_sdk_download", lambda: download("nested/说明.txt", cache="deleted"))
    probe(
        "delete_branch_sdk", lambda: api.delete_branch(repo, repo_type=typ, branch="audit-branch")
    )
    probe("delete_tag_sdk", lambda: api.delete_tag(repo, repo_type=typ, tag="audit-v1"))
finally:
    probe("delete_repo_cleanup", lambda: api.delete_repo(repo, repo_type=typ))
    probe("verify_deleted", lambda: raw("GET", prefix))
    client.close()
