import base64
import json
import os
import subprocess
import sys
import uuid
from pathlib import Path

from huggingface_hub import HfApi

from hf_mock.security import Redactor

root = Path(os.environ["HF_AUDIT_OUTPUT"])
root.mkdir(parents=True, exist_ok=True)
service, typ = sys.argv[1:3]
token = os.environ["HF_AUDIT_TOKEN"]
endpoint = os.environ["HF_AUDIT_ENDPOINT"].rstrip("/")
api = HfApi(endpoint=endpoint, token=token)
user = api.whoami()["name"]
repo = user + "/hf-audit-git-" + uuid.uuid4().hex[:12]
basic = base64.b64encode(f"{user}:{token}".encode()).decode()
redact = Redactor([token, basic])
results = []
env = {
    **os.environ,
    "GIT_CONFIG_COUNT": "1",
    "GIT_CONFIG_KEY_0": "http.extraHeader",
    "GIT_CONFIG_VALUE_0": "Authorization: Basic " + basic,
    "GIT_TERMINAL_PROMPT": "0",
    "GIT_LFS_SKIP_SMUDGE": "1",
}
url = endpoint + ("" if typ == "model" else "/" + typ + "s") + "/" + repo + ".git"


def git(args, cwd=root):
    r = subprocess.run(["git", *args], cwd=cwd, env=env, capture_output=True, text=True, timeout=45)
    return {"exit": r.returncode, "stdout": r.stdout[:2000], "stderr": r.stderr[:2000]}


def p(name, fn):
    try:
        v = {"name": name, "data": fn()}
    except Exception as e:
        v = {"name": name, "error": type(e).__name__ + ": " + str(e)[:1500]}
    results.append(redact.clean(v))
    (root / f"{service}-{typ}-git.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2)
    )
    print(name, flush=True)


api.create_repo(repo, repo_type=typ, private=False)
try:
    api.upload_file(
        repo_id=repo,
        repo_type=typ,
        path_in_repo="README.md",
        path_or_fileobj=b"# Git compatibility fixture\n",
    )
    p("ls_remote", lambda: git(["ls-remote", url]))
    p("clone", lambda: git(["clone", "--no-checkout", url, str(root / f"clone-{service}-{typ}")]))
    work = root / f"git-source-{service}-{typ}"
    work.mkdir(exist_ok=True)
    git(["init", "--initial-branch=audit-git"], cwd=work)
    (work / "git-file.txt").write_text("temporary git write fixture\n")
    git(["add", "git-file.txt"], cwd=work)
    git(
        [
            "-c",
            "user.name=HF Audit",
            "-c",
            "user.email=hf-audit@example.com",
            "commit",
            "-m",
            "temporary compatibility fixture",
        ],
        cwd=work,
    )
    p("push_branch", lambda: git(["push", url, "HEAD:refs/heads/audit-git"], cwd=work))
    p("verify_push", lambda: api.list_repo_files(repo, repo_type=typ, revision="audit-git"))
finally:
    p("cleanup", lambda: (api.delete_repo(repo, repo_type=typ), "deleted")[1])
