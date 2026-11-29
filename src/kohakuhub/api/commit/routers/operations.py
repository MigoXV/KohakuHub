"""HF NDJSON transport. Validation and commit lifecycle live outside HTTP."""

from enum import Enum
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from kohakuhub.application.commits import execute_commit, CommitConflict
from kohakuhub.auth.dependencies import get_current_user
from kohakuhub.auth.permissions import check_repo_write_permission
from kohakuhub.config import cfg
from kohakuhub.db_operations import get_repository
from kohakuhub.domain.commits import parse_commit, InvalidCommit, git_blob_id
from kohakuhub.infrastructure.versions import public_commit
from kohakuhub.infrastructure.xet import StorageUnavailable
from kohakuhub.utils.lakefs import get_lakefs_client, lakefs_repo_name

router = APIRouter()


class RepoType(str, Enum):
    model = "model"
    dataset = "dataset"
    space = "space"


calculate_git_blob_sha1 = git_blob_id


def build_public_repo_path(repo_type, repo_id):
    kind = repo_type.value if isinstance(repo_type, RepoType) else repo_type
    return repo_id if kind == "model" else f"{kind}s/{repo_id}"


@router.post("/{repo_type}s/{namespace}/{name}/commit/{revision}")
async def commit(
    repo_type: RepoType,
    namespace: str,
    name: str,
    revision: str,
    request: Request,
    user=Depends(get_current_user),
):
    if request.query_params.get("create_pr") in {"1", "true", "True"}:
        raise HTTPException(
            501,
            detail={"error": "Pull requests are not implemented"},
            headers={
                "X-Error-Code": "NotImplemented",
                "X-Error-Message": "Pull requests are not implemented",
            },
        )
    repo = get_repository(repo_type.value, namespace, name)
    if repo is None:
        raise HTTPException(
            404,
            detail={"error": "Repository not found"},
            headers={"X-Error-Code": "RepoNotFound"},
        )
    check_repo_write_permission(repo, user)
    try:
        parsed = parse_commit(await request.body())
        storage_id = await execute_commit(
            repo,
            user,
            lakefs_repo_name(repo_type.value, repo.full_id),
            revision,
            parsed,
            get_lakefs_client(),
        )
    except InvalidCommit as exc:
        raise HTTPException(400, detail={"error": str(exc)}) from exc
    except CommitConflict as exc:
        raise HTTPException(412, detail={"error": exc.message}) from exc
    except StorageUnavailable as exc:
        raise HTTPException(503, detail={"error": str(exc)}) from exc
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(
                404,
                detail={"error": "Revision or source file not found"},
                headers={"X-Error-Code": "RevisionNotFound"},
            ) from exc
        raise HTTPException(503, detail={"error": "Storage operation failed"}) from exc
    except TimeoutError as exc:
        raise HTTPException(
            503, detail={"error": "Publication temporarily unavailable"}
        ) from exc
    oid = public_commit(repo, storage_id)
    return {
        "commitUrl": f"{cfg.app.base_url}/{build_public_repo_path(repo_type, repo.full_id)}/commit/{oid}",
        "commitOid": oid,
        "pullRequestUrl": None,
    }
