"""KohakuHub API 应用组装与连接生命周期。"""

import asyncio
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from kohakuhub.api.repo.utils.hf import hf_repo_not_found
from kohakuhub.api.router import create_router
from kohakuhub.auth.permissions import RepoReadDeniedError
from kohakuhub.config import cfg
from kohakuhub.db import db, init_db
from kohakuhub.logger import get_logger
from kohakuhub.utils.s3 import init_storage

logger = get_logger("MAIN")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Validate configuration for production safety
    config_warnings = cfg.validate_production_safety()
    if config_warnings:
        logger.warning("=" * 80)
        logger.warning("CONFIGURATION WARNINGS - Using default/test values:")
        logger.warning("=" * 80)
        for warning in config_warnings:
            logger.warning(f"  - {warning}")
        logger.warning("=" * 80)
        logger.warning(
            "These defaults are fine for development/testing but MUST be changed for production!"
        )
        logger.warning("=" * 80)

    init_db()
    init_storage()

    # Initialize L2 cache (Valkey) — silent if disabled or unreachable.
    # Runs the boot-time flush coordinator so Mode-B namespaces are wiped
    # whenever Valkey's run_id has changed since the last seen value
    # (i.e., Valkey was restarted, even if the API was not).
    from kohakuhub.cache import init_cache, close_cache as _close_cache

    await init_cache()
    from kohakuhub.application.commits import recover_operations
    from kohakuhub.application.cleanup import retry_cleanup
    from kohakuhub.application.dataset_copy import recover_dataset_copies
    from kohakuhub.application.discovery import reindex_discovery

    async def reconcile():
        while True:
            try:
                await recover_operations()
                await recover_dataset_copies()
                await retry_cleanup()
            except Exception as exc:
                logger.error(f"Storage reconciliation failed: {type(exc).__name__}")
            await asyncio.sleep(15)

    repair_task = asyncio.create_task(reconcile(), name="storage-reconciliation")

    async def refresh_discovery():
        while True:
            try:
                await reindex_discovery()
            except Exception as exc:
                logger.error(f"Discovery reconciliation failed: {type(exc).__name__}")
            await asyncio.sleep(15)

    discovery_task = asyncio.create_task(refresh_discovery(), name="discovery-index")
    maintenance_tasks = [repair_task, discovery_task]
    if cfg.xet.enabled and cfg.xet.auto_migrate_lfs:
        from kohakuhub.application.xet_migration import maintain_xet_migrations

        maintenance_tasks.append(
            asyncio.create_task(maintain_xet_migrations(), name="xet-lfs-migration")
        )
    if not cfg.app.disable_dataset_viewer:
        from kohakuhub.api.datasetviewer.audio import (
            maintain_audio_cache,
            stop_audio_preparations,
        )

        maintenance_tasks.append(
            asyncio.create_task(maintain_audio_cache(), name="dataset-audio-cache")
        )
    try:
        yield
    finally:
        for task in maintenance_tasks:
            task.cancel()
        await asyncio.gather(*maintenance_tasks, return_exceptions=True)
        if not cfg.app.disable_dataset_viewer:
            await stop_audio_preparations()
        # Drop the LakeFS REST client's pooled httpx connections so the
        # worker exits cleanly. Without this the keepalive sockets leak
        # at shutdown and can hold the process from terminating.
        from kohakuhub.lakefs_rest_client import close_lakefs_rest_client
        from kohakuhub.infrastructure.xet import close_client as close_xet_client

        await close_lakefs_rest_client()
        await close_xet_client()
        await _close_cache()
        if not db.is_closed():
            db.close()


def create_app() -> FastAPI:
    app = FastAPI(
        title="Kohaku Hub",
        description="HuggingFace-compatible hub with LakeFS and S3 storage",
        version="0.0.1",
        lifespan=lifespan,
        docs_url=f"{cfg.app.api_base}/docs",
        redoc_url=f"{cfg.app.api_base}/redoc",
    )

    from starlette.exceptions import HTTPException as StarletteHTTPException
    from kohakuhub.api.errors import serialize_http_error

    app.add_exception_handler(StarletteHTTPException, serialize_http_error)

    class RequestIdMiddleware(BaseHTTPMiddleware):
        """Attach an ``X-Request-Id`` header to every response.

        ``huggingface_hub.HfHubHTTPError`` reads this header (falling back to
        ``X-Amzn-Trace-Id`` / ``X-Amz-Cf-Id``) and embeds the value in the
        exception's ``request_id`` attribute. Surfacing it on every response —
        success and failure alike — gives operators a correlation token for
        debugging across the backend logs and the client traceback.

        If the client already supplied an ``X-Request-Id`` header (e.g. upstream
        gateway, load test rig), we echo it back rather than overwriting.
        """

        async def dispatch(self, request: Request, call_next):
            from kohakuhub.application.dataset_addresses import resolve_read_path
            resolve_read_path(request.scope, cfg.app.api_base)
            incoming = request.headers.get("x-request-id")
            request_id = incoming or uuid.uuid4().hex
            response = await call_next(request)
            response.headers.setdefault("X-Request-Id", request_id)
            return response

    app.add_middleware(RequestIdMiddleware)

    @app.exception_handler(RepoReadDeniedError)
    async def _repo_read_denied_handler(request: Request, exc: RepoReadDeniedError):
        """Convert ``RepoReadDeniedError`` into HF's ``RepoNotFound`` wire shape.

        Centralizing the conversion here gives every endpoint that calls
        ``check_repo_read_permission`` the same privacy-preserving wire shape
        for free — info / tree / paths-info / resolve HEAD/GET / commits /
        likes / stats / xet-lookup all stop emitting raw ``HTTPException(401|403)``
        bodies and start emitting ``404 + X-Error-Code: RepoNotFound`` with an
        empty body. ``huggingface_hub.utils._http.hf_raise_for_status`` then
        raises ``RepositoryNotFoundError`` on the client, which is what
        downstream libraries (``transformers``, ``datasets``, …) key off for
        actionable error messages.

        See ``RepoReadDeniedError``'s docstring for the full propagation
        story. Short version: the inheritance choice (``Exception``, not
        ``HTTPException``) keeps the fallback decorator's ``except
        HTTPException`` from translating it into a 4xx, **and** an explicit
        ``except RepoReadDeniedError: raise`` in
        ``api/fallback/decorators.py`` keeps the generic ``except
        Exception`` from collapsing it into a 500. Both are needed; missing
        either degrades the wire shape silently. The chain probe is
        intentionally not entered for this case — the strict-consistency
        "local namespace wins absolutely" rule applies even when the local
        layer is hiding the repo.
        """
        repo_id = getattr(request.state, "original_dataset_id", exc.repo_id)
        return hf_repo_not_found(repo_id, exc.repo_type)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        # Needed for the pure-client preview path (safetensors/parquet): the SPA
        # issues cross-origin Range reads against /resolve/ and follows the 302 to
        # MinIO. Without explicit expose_headers, browsers strip everything beyond
        # the "CORS-safelisted" set, hiding Content-Range / X-Linked-* / ETag from
        # JS. Keep in sync with the header set emitted by _get_file_metadata in
        # src/kohakuhub/api/files.py.
        expose_headers=[
            "Accept-Ranges",
            "Content-Range",
            "Content-Length",
            "ETag",
            "Location",
            "X-Repo-Commit",
            "X-Linked-Etag",
            "X-Linked-Size",
            "X-Cleanup-State",
            "X-Cleanup-Id",
            "X-Xet-Hash",
            # Chain trace (#78): the admin chain tester reads X-Chain-Trace
            # from the response of a real request to render the per-hop
            # timeline. The header carries no protocol semantics for
            # huggingface_hub clients, which ignore unknown headers.
            "X-Chain-Trace",
        ],
    )

    app.include_router(create_router())

    from kohakuhub.application.organizations import OrganizationError
    from kohakuhub.infrastructure.organizations import OrganizationConflict
    from fastapi.responses import JSONResponse

    @app.exception_handler(OrganizationError)
    async def organization_error_handler(request, exc):
        return JSONResponse({"error": exc.message}, status_code=exc.status)

    @app.exception_handler(OrganizationConflict)
    async def organization_conflict_handler(request, exc):
        return JSONResponse({"error": str(exc)}, status_code=409)

    return app


app = create_app()
