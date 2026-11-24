"""API 信息与进程健康检查。"""

from fastapi import APIRouter

from kohakuhub.config import cfg

router = APIRouter()


@router.get(cfg.app.api_base)
def root():
    """Root endpoint with API information."""
    return {
        "name": "Kohaku Hub",
        "version": "0.0.1",
        "description": "HuggingFace-compatible hub with LakeFS and S3 storage",
        "endpoints": {
            "api": cfg.app.api_base,
            "auth": f"{cfg.app.api_base}/auth",
            "docs": f"{cfg.app.api_base}/docs",
            "redoc": f"{cfg.app.api_base}/redoc",
        },
    }


@router.get("/health")
def health():
    """Health check endpoint."""
    return {"status": "ok"}
