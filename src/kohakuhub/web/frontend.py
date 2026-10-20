"""由 FastAPI 同源提供 React 页面，保留 API 与协议路由的响应边界。"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

WEB_DIST_DIR = Path(__file__).resolve().parents[2] / "web" / "dist"


class FrontendCachePolicy:
    """HTML 每次重新验证，避免发布后继续引用旧哈希资源；响应体直接透传。"""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        async def send_response(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                if (
                    "text/html" in headers.get("content-type", "")
                    and "cache-control" not in headers
                ):
                    headers["Cache-Control"] = "no-cache"
            await send(message)

        await self.app(scope, receive, send_response)


class BuildAssets(StaticFiles):
    """Vite 带内容哈希的资源可长期缓存；文件响应仍支持 ETag 与 Range。"""

    def file_response(self, full_path, stat_result, scope, status_code=200):
        response = super().file_response(full_path, stat_result, scope, status_code)
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


def configure_frontend(app: FastAPI, directory: Path = WEB_DIST_DIR) -> None:
    """业务路由注册后调用；构建产物缺失时立即给出可执行的修复提示。"""
    if not all(
        (directory / entry).is_file() for entry in ("index.html", "admin/index.html")
    ):
        raise RuntimeError(
            f"前端构建产物缺失：{directory}（需要 index.html 和 admin/index.html）。"
            "请先运行 pnpm --dir src/web install 和 pnpm --dir src/web run build。"
        )

    async def not_found(path: str = "") -> None:
        raise HTTPException(status_code=404, detail="Endpoint not found")

    # Unknown API and protocol requests must never become successful HTML pages,
    # including browser requests carrying Accept: text/html.
    prefixes = {"/api", "/admin/api", "/org", "/reconstructions"}
    from kohakuhub.config import cfg

    prefixes.add(cfg.app.api_base.rstrip("/"))
    for prefix in sorted(prefixes):
        for path in (prefix, f"{prefix}/{{path:path}}"):
            app.add_api_route(
                path, not_found, methods=["GET", "HEAD"], include_in_schema=False
            )
    for path in (
        "/{namespace}/{name}.git",
        "/{namespace}/{name}.git/{path:path}",
        "/{type}s/{namespace}/{name}.git/{path:path}",
    ):
        app.add_api_route(
            path, not_found, methods=["GET", "HEAD"], include_in_schema=False
        )

    # Static mounts also enforce 404 for missing resources with HTML Accept.
    for prefix in ("assets", "images", "documentation", "admin/images"):
        asset_dir = directory / prefix
        if asset_dir.is_dir():
            files = BuildAssets if prefix == "assets" else StaticFiles
            app.mount(
                f"/{prefix}", files(directory=asset_dir), name=prefix.replace("/", "-")
            )
    app.frontend(
        "/admin", directory=directory / "admin", fallback="index.html", check_dir=True
    )
    app.frontend("/", directory=directory, fallback="index.html", check_dir=True)
    app.add_middleware(FrontendCachePolicy)
