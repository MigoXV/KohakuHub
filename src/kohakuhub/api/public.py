"""HF 客户端使用的根路径下载接口；复用文件路由与回退流程。"""

from fastapi import APIRouter, Depends, HTTPException, Request

from kohakuhub.api.fallback import with_repo_fallback
from kohakuhub.api.files import resolve_file_get, resolve_file_head
from kohakuhub.api.repo.utils.hf import HFErrorCode
from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.db import User
from kohakuhub.db_operations import get_repository
from kohakuhub.logger import get_logger

logger = get_logger("FILES")
router = APIRouter()


@router.head("/{namespace}/{name}/resolve/{revision}/{path:path}")
@router.head("/{type}s/{namespace}/{name}/resolve/{revision}/{path:path}")
@with_repo_fallback("resolve")
async def public_resolve_head(
    namespace: str,
    name: str,
    revision: str,
    path: str,
    request: Request,
    type: str = "model",
    fallback: bool = True,
    user: User | None = Depends(get_optional_user),
):
    """Public HEAD endpoint without /api prefix - returns file metadata only."""
    logger.debug(f"HEAD {type}/{namespace}/{name}/resolve/{revision}/{path}")

    repo = get_repository(type, namespace, name)
    if not repo:
        logger.warning(f"Repository not found: {type}/{namespace}/{name}")
        # Public resolve is on the critical `huggingface_hub` download path;
        # emit the HF-compatible headers so the client raises
        # `RepositoryNotFoundError` with a useful server_message instead of
        # a generic HfHubHTTPError — transformers / datasets / etc. all
        # special-case the named exception.
        raise HTTPException(
            status_code=404,
            detail={"error": f"Repository '{namespace}/{name}' not found"},
            headers={
                "X-Error-Code": HFErrorCode.REPO_NOT_FOUND,
                "X-Error-Message": f"Repository '{namespace}/{name}' ({type}) not found",
            },
        )

    return await resolve_file_head(
        repo_type=type,
        namespace=namespace,
        name=name,
        revision=revision,
        path=path,
        request=request,
        user=user,
    )


@router.get("/{namespace}/{name}/resolve/{revision}/{path:path}")
@router.get("/{type}s/{namespace}/{name}/resolve/{revision}/{path:path}")
@with_repo_fallback("resolve")
async def public_resolve_get(
    namespace: str,
    name: str,
    revision: str,
    path: str,
    request: Request,
    type: str = "model",
    fallback: bool = True,
    user: User | None = Depends(get_optional_user),
):
    """Public GET endpoint without /api prefix - redirects to S3 download."""
    logger.debug(f"GET {type}/{namespace}/{name}/resolve/{revision}/{path}")

    repo = get_repository(type, namespace, name)
    if not repo:
        logger.warning(f"Repository not found: {type}/{namespace}/{name}")
        # Public resolve is on the critical `huggingface_hub` download path;
        # emit the HF-compatible headers so the client raises
        # `RepositoryNotFoundError` with a useful server_message instead of
        # a generic HfHubHTTPError — transformers / datasets / etc. all
        # special-case the named exception.
        raise HTTPException(
            status_code=404,
            detail={"error": f"Repository '{namespace}/{name}' not found"},
            headers={
                "X-Error-Code": HFErrorCode.REPO_NOT_FOUND,
                "X-Error-Message": f"Repository '{namespace}/{name}' ({type}) not found",
            },
        )

    return await resolve_file_get(
        repo_type=type,
        namespace=namespace,
        name=name,
        revision=revision,
        path=path,
        request=request,
        user=user,
    )
