"""Repository-scoped CAS tokens and compatibility downloads."""

import hmac
import time
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse, Response, StreamingResponse

from kohakuhub.auth.dependencies import get_current_user, get_optional_user
from kohakuhub.auth.permissions import (
    check_repo_read_permission,
    check_repo_write_permission,
)
from kohakuhub.db import Repository
from kohakuhub.db_operations import get_repository
from kohakuhub.infrastructure import xet

router = APIRouter()


def download_range(value, size):
    interval = xet.parse_byte_range(value, size)
    if interval is not None:
        return interval
    raise HTTPException(
        416,
        "Requested range is not satisfiable",
        headers={"Content-Range": f"bytes */{size}", "Accept-Ranges": "bytes"},
    )


@router.api_route("/xet-download/{repo_id}/{sha256}", methods=["GET", "HEAD"])
async def compatibility_download(
    repo_id: int,
    sha256: str,
    request: Request,
    expires: int,
    signature: str,
    filename: str = Query("", max_length=2048),
):
    if (
        not xet.valid_hash(sha256)
        or not xet.valid_hash(signature)
        or expires <= time.time()
        or not 0 < repo_id < 2**63
    ):
        raise HTTPException(404, "Download not found")
    repo = Repository.get_or_none(Repository.id == repo_id)
    if (
        repo is None
        or not xet.supports_repo(repo)
        or not hmac.compare_digest(
            signature, xet.compatibility_signature(repo, sha256, filename, expires)
        )
    ):
        raise HTTPException(404, "Download not found")
    blob = xet.native_blob(repo, sha256)
    if blob is None:
        raise HTTPException(404, "Download not found")

    etag = f'"{sha256}"'
    headers = {
        "Accept-Ranges": "bytes",
        "ETag": etag,
        "Cache-Control": "private, no-store",
    }
    if filename:
        encoded = quote(filename, safe="")
        headers["Content-Disposition"] = (
            f"attachment; filename=\"{encoded}\"; filename*=UTF-8''{encoded}"
        )
    start, end, status = 0, blob.size, 200
    raw_range = request.headers.get("Range")
    if raw_range and request.headers.get("If-Range", etag) == etag:
        start, end = download_range(raw_range, blob.size)
        status = 206
        headers["Content-Range"] = f"bytes {start}-{end - 1}/{blob.size}"
    headers["Content-Length"] = str(end - start)
    if request.method == "HEAD":
        return Response(
            status_code=status, headers=headers, media_type="application/octet-stream"
        )
    resource = xet.repo_scope(repo)
    if status == 206 and end - start <= xet.VERIFIED_RANGE_MAX_BYTES:
        try:
            data = await xet.read_verified_range(resource, blob, start, end)
        except xet.StorageUnavailable as exc:
            raise HTTPException(502, "Xet storage could not verify this range") from exc
        if data is not None:
            return Response(
                data, status_code=status, headers=headers, media_type="application/octet-stream"
            )
    return StreamingResponse(
        xet.stream_content(resource, blob.xet_hash, blob.size, start, end),
        status_code=status,
        headers=headers,
        media_type="application/octet-stream",
    )


def token_response(resource, user, *, write=False):
    headers = xet.get_token_headers(resource, user, write=write)
    return JSONResponse(
        {
            "casUrl": headers["X-Xet-Cas-Url"],
            "accessToken": headers["X-Xet-Access-Token"],
            "exp": int(headers["X-Xet-Token-Expiration"]),
        },
        headers=headers,
    )


def xet_repository(repo_type, namespace, name):
    repo = get_repository(repo_type, namespace, name)
    if repo is None or not xet.supports_repo(repo):
        raise HTTPException(
            404, "Xet repository not found", headers={"X-Error-Code": "RepoNotFound"}
        )
    return repo


@router.get("/{repo_type}s/{namespace}/{name}/xet-read-token/{revision:path}")
def get_xet_read_token(
    repo_type: str,
    namespace: str,
    name: str,
    revision: str,
    user=Depends(get_optional_user),
):
    repo = xet_repository(repo_type, namespace, name)
    check_repo_read_permission(repo, user)
    return token_response(xet.repo_scope(repo), user)


@router.get("/{repo_type}s/{namespace}/{name}/xet-write-token/{revision:path}")
def get_xet_write_token(
    repo_type: str,
    namespace: str,
    name: str,
    revision: str,
    user=Depends(get_current_user),
):
    repo = xet_repository(repo_type, namespace, name)
    check_repo_write_permission(repo, user)
    return token_response(xet.repo_scope(repo), user, write=True)
