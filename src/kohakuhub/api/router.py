"""集中组装 HTTP 接口，保留 HF、Git/LFS 和管理端各自的协议路径。

当前不增加 v1：HF SDK 使用固定 URL，尚无并行维护第二版协议的需求。
"""

from fastapi import APIRouter

from kohakuhub.api import (
    admin,
    avatar,
    branches,
    buckets,
    collections,
    files,
    likes,
    meta,
    misc,
    not_implemented,
    public,
    settings,
    stats,
    validation,
)
from kohakuhub.api.auth import external_tokens
from kohakuhub.api.auth.router import router as auth_router
from kohakuhub.api.commit import history as commit_history
from kohakuhub.api.commit import router as commits
from kohakuhub.api.git.routers import http as git_http
from kohakuhub.api.git.routers import lfs, ssh_keys
from kohakuhub.api.invitation import router as invitation
from kohakuhub.api.org import router as org
from kohakuhub.api.org.router import hf_router
from kohakuhub.api.quota import router as quota
from kohakuhub.api.repo.routers import crud as repo_crud
from kohakuhub.api.repo.routers import discovery
from kohakuhub.api.repo.routers import info as repo_info
from kohakuhub.api.repo.routers import tree as repo_tree
from kohakuhub.api.xet.routers import xet as xet_token
from kohakuhub.config import cfg
from kohakuhub.logger import get_logger

logger = get_logger("API")


def create_router() -> APIRouter:
    """按原有优先级注册接口；应用层只需要挂载这个总路由。"""
    router = APIRouter()
    router.include_router(auth_router, prefix=cfg.app.api_base)
    router.include_router(
        external_tokens.router, prefix=cfg.app.api_base, tags=["auth"]
    )
    router.include_router(collections.router, prefix=cfg.app.api_base)
    if cfg.xet.enabled:
        router.include_router(buckets.router, prefix=cfg.app.api_base, tags=["buckets"])
        router.include_router(buckets.download_router, tags=["buckets"])
    router.include_router(
        repo_crud.router, prefix=cfg.app.api_base, tags=["repositories"]
    )
    router.include_router(
        repo_info.router, prefix=cfg.app.api_base, tags=["repositories"]
    )
    router.include_router(
        discovery.router, prefix=cfg.app.api_base, tags=["discovery"]
    )
    router.include_router(
        repo_tree.router, prefix=cfg.app.api_base, tags=["repositories"]
    )
    router.include_router(files.router, prefix=cfg.app.api_base, tags=["files"])
    router.include_router(commits, prefix=cfg.app.api_base, tags=["commits"])
    router.include_router(
        commit_history.router, prefix=cfg.app.api_base, tags=["commits"]
    )
    router.include_router(lfs.router, tags=["lfs"])
    router.include_router(branches.router, prefix=cfg.app.api_base, tags=["branches"])
    router.include_router(settings.router, prefix=cfg.app.api_base, tags=["settings"])
    router.include_router(avatar.router, prefix=cfg.app.api_base, tags=["avatars"])
    router.include_router(likes.router, prefix=cfg.app.api_base, tags=["likes"])
    router.include_router(stats.router, prefix=cfg.app.api_base, tags=["stats"])
    router.include_router(invitation, prefix=cfg.app.api_base, tags=["invitations"])
    router.include_router(quota, tags=["quota"])
    router.include_router(admin.router, prefix="/admin/api", tags=["admin"])
    router.include_router(misc.router, prefix=cfg.app.api_base, tags=["utils"])
    router.include_router(org, prefix="/org", tags=["organizations"])
    router.include_router(hf_router, prefix=cfg.app.api_base)
    router.include_router(git_http.router, tags=["git"])
    router.include_router(ssh_keys.router, tags=["ssh-keys"])
    router.include_router(validation.router, tags=["validation"])
    if cfg.xet.enabled:
        router.include_router(xet_token.router, prefix=cfg.app.api_base, tags=["xet"])

    if not cfg.app.disable_dataset_viewer:
        from kohakuhub.api.datasetviewer.audio import router as dataset_audio
        from kohakuhub.api.datasetviewer.repository import router as dataset_viewer
        from kohakuhub.api.datasetviewer.statistics import router as dataset_statistics

        router.include_router(dataset_statistics, prefix=cfg.app.api_base)
        router.include_router(dataset_viewer, prefix=cfg.app.api_base)
        router.include_router(dataset_audio, prefix=cfg.app.api_base)
        logger.info("Dataset Viewer enabled (Kohaku Software License 1.0)")
    else:
        logger.info("Dataset Viewer disabled (AGPL-3 only build)")

    # 兜底功能最后注册，避免遮蔽已经实现的具体接口。
    router.include_router(
        not_implemented.router,
        prefix=cfg.app.api_base,
        tags=["not-implemented"],
    )
    router.include_router(public.router)
    router.include_router(meta.router)
    return router
