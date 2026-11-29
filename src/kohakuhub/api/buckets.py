"""Hugging Face Bucket metadata and publication API."""

import re
import tempfile
from datetime import datetime, timezone
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from peewee import IntegrityError, SqliteDatabase, fn
from pydantic import BaseModel, ValidationError
from starlette.responses import JSONResponse, StreamingResponse

from kohakuhub.api.xet.routers.xet import token_response
from kohakuhub.auth.dependencies import get_current_user_or_admin, get_optional_user
from kohakuhub.auth.permissions import (
    RepoReadDeniedError,
    check_namespace_permission,
    check_repo_delete_permission,
    check_repo_read_permission,
    check_repo_write_permission,
)
from kohakuhub.config import cfg
from kohakuhub.db import Bucket, BucketFile, Repository, RepositoryXetBlob, User, db
from kohakuhub.infrastructure import xet
from kohakuhub.logger import get_logger

logger = get_logger("BUCKETS")
router = APIRouter()
download_router = APIRouter()


class BucketSettings(BaseModel):
    private: bool | None = None
    visibility: str | None = None


class Paths(BaseModel):
    paths: list[str]


class Operation(BaseModel):
    type: str
    path: str
    xetHash: str | None = None
    mtime: datetime | None = None
    contentType: str | None = None
    sourceRepoType: str | None = None
    sourceRepoId: str | None = None


def name_checked(name):
    if (
        not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,95}", name)
        or any(value in name for value in ("--", ".."))
        or name[-1] in ".-"
    ):
        raise HTTPException(400, "Invalid bucket name")
    return name


def path_checked(path):
    if (
        len(path.encode()) > 1024
        or re.search(r"[\x00-\x1f\x7f\\]", path)
        or any(part in ("", ".", "..") for part in path.split("/"))
    ):
        raise HTTPException(400, "Invalid bucket path")
    return path


def namespace_for(namespace, user):
    if namespace == "me":
        if user is None:
            raise HTTPException(401, "Authentication required")
        return user.username
    return namespace


def bucket_transaction():
    return db.atomic("IMMEDIATE") if isinstance(db, SqliteDatabase) else db.atomic()


def get_bucket(namespace, name, user, *, lock=False, is_admin=False):
    query = Bucket.select().where(
        Bucket.namespace == namespace_for(namespace, user), Bucket.name == name
    )
    if lock and not isinstance(db, SqliteDatabase):
        query = query.for_update()
    bucket = query.get_or_none()
    if bucket is None:
        raise HTTPException(
            404, "Bucket not found", headers={"X-Error-Code": "RepoNotFound"}
        )
    check_repo_read_permission(bucket, user, is_admin)
    return bucket


def utc(value):
    return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).astimezone(
        timezone.utc
    )


def wire_datetime(value):
    return utc(value).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def info(bucket):
    size, count = (
        BucketFile.select(
            fn.COALESCE(fn.SUM(BucketFile.size), 0), fn.COUNT(BucketFile.id)
        )
        .where(BucketFile.bucket == bucket)
        .tuples()
        .get()
    )
    return {
        "id": bucket.full_id,
        "private": bucket.private,
        "createdAt": wire_datetime(bucket.created_at),
        "size": int(size),
        "totalFiles": count,
    }


def entry(file):
    return {
        "type": "file",
        "path": file.path,
        "xetHash": file.xet_hash,
        "size": file.size,
        "mtime": wire_datetime(file.modified_at),
        "uploadedAt": wire_datetime(file.uploaded_at),
    }


@router.post("/buckets/{namespace}/{name}", status_code=201)
def create_bucket(
    namespace: str,
    name: str,
    settings: BucketSettings,
    auth=Depends(get_current_user_or_admin),
):
    user, admin = auth
    namespace = namespace_for(namespace, user)
    check_namespace_permission(namespace, user, is_admin=admin)
    owner = User.get_or_none(User.username == namespace)
    if owner is None:
        raise HTTPException(404, "Namespace not found")
    if settings.visibility not in (None, "private", "public"):
        raise HTTPException(400, "Invalid bucket visibility")
    try:
        bucket = Bucket.create(
            namespace=namespace,
            name=name_checked(name),
            owner=owner,
            created_by=user,
            private=(
                settings.visibility == "private"
                if settings.visibility
                else bool(settings.private)
            ),
        )
    except IntegrityError as exc:
        raise HTTPException(409, "Bucket already exists") from exc
    return {"url": f"{cfg.app.base_url.rstrip('/')}/buckets/{bucket.full_id}"}


@router.get("/buckets")
@router.get("/buckets/{namespace}")
def list_buckets(
    namespace: str = "", search: str = "", user=Depends(get_optional_user)
):
    query = Bucket.select().order_by(Bucket.namespace, Bucket.name)
    if namespace:
        query = query.where(Bucket.namespace == namespace_for(namespace, user))
    if search:
        query = query.where(Bucket.name.contains(search))
    results = []
    for bucket in query.iterator():
        try:
            check_repo_read_permission(bucket, user)
        except RepoReadDeniedError:
            continue
        results.append(info(bucket))
    return results


@router.get("/buckets/{namespace}/{name}")
def bucket_info(namespace: str, name: str, user=Depends(get_optional_user)):
    bucket = get_bucket(namespace, name, user)
    details = info(bucket)
    for key, permission in (
        ("canWrite", check_repo_write_permission),
        ("canManage", check_repo_delete_permission),
    ):
        try:
            details[key] = permission(bucket, user)
        except HTTPException:
            details[key] = False
    return details


@router.put("/buckets/{namespace}/{name}/settings")
def update_bucket(
    namespace: str,
    name: str,
    settings: BucketSettings,
    auth=Depends(get_current_user_or_admin),
):
    user, admin = auth
    with bucket_transaction():
        bucket = get_bucket(namespace, name, user, lock=True, is_admin=admin)
        check_repo_delete_permission(bucket, user, admin)
        if settings.private is None:
            raise HTTPException(400, "Specify private")
        bucket.private = settings.private
        bucket.save(only=[Bucket.private])
    return info(bucket)


@router.delete("/buckets/{namespace}/{name}")
def delete_bucket(namespace: str, name: str, auth=Depends(get_current_user_or_admin)):
    user, admin = auth
    with bucket_transaction():
        bucket = get_bucket(namespace, name, user, lock=True, is_admin=admin)
        check_repo_delete_permission(bucket, user, admin)
        bucket.delete_instance()
    return {"ok": True}


def move_bucket(source, target, user, admin):
    try:
        source_namespace, source_name = source.split("/", 1)
        destination, name = target.split("/", 1)
    except ValueError as exc:
        raise HTTPException(400, "Invalid bucket identifier") from exc
    destination = namespace_for(destination, user)
    check_namespace_permission(destination, user, is_admin=admin)
    owner = User.get_or_none(User.username == destination)
    if owner is None:
        raise HTTPException(404, "Destination namespace not found")
    try:
        with bucket_transaction():
            bucket = get_bucket(
                source_namespace, source_name, user, lock=True, is_admin=admin
            )
            check_repo_delete_permission(bucket, user, admin)
            if bucket.namespace != destination:
                bucket.created_by = user
            bucket.namespace, bucket.name, bucket.owner = (
                destination,
                name_checked(name),
                owner,
            )
            bucket.save()
    except IntegrityError as exc:
        raise HTTPException(409, "Bucket already exists") from exc
    return {"url": f"{cfg.app.base_url.rstrip('/')}/buckets/{bucket.full_id}"}


@router.get("/buckets/{namespace}/{name}/tree")
@router.get("/buckets/{namespace}/{name}/tree/{prefix:path}")
def tree(
    request: Request,
    namespace: str,
    name: str,
    prefix: str = "",
    recursive: bool = False,
    cursor: str = "",
    user=Depends(get_optional_user),
):
    bucket = get_bucket(namespace, name, user)
    path_key = BucketFile.path.collate(
        "BINARY" if isinstance(db, SqliteDatabase) else '"C"'
    )
    if prefix:
        prefix = path_checked(prefix.rstrip("/")) + "/"
    query = BucketFile.select().where(BucketFile.bucket == bucket)
    if prefix:
        query = query.where(path_key >= prefix, path_key < prefix[:-1] + "0")
    results, after, last_directory = [], cursor, ""
    while True:
        rows = list(query.where(path_key > after).order_by(path_key).limit(1001))
        for file in rows:
            first, sep, _ = file.path[len(prefix) :].partition("/")
            directory = prefix + first if sep and not recursive else ""
            if not directory or directory != last_directory:
                if len(results) == 1000:
                    query_string = request.url.include_query_params(cursor=after).query
                    link = f"{cfg.app.base_url.rstrip('/')}{request.url.path}?{query_string}"
                    return JSONResponse(
                        results, headers={"Link": f'<{link}>; rel="next"'}
                    )
                results.append(
                    {"type": "directory", "path": directory}
                    if directory
                    else entry(file)
                )
                last_directory = directory
            after = file.path
        if len(rows) < 1001:
            return results


@router.post("/buckets/{namespace}/{name}/paths-info")
def paths_info(namespace: str, name: str, body: Paths, user=Depends(get_optional_user)):
    bucket = get_bucket(namespace, name, user)
    if len(body.paths) > 1000:
        raise HTTPException(413, "Too many paths")
    return [
        entry(file)
        for file in BucketFile.select().where(
            BucketFile.bucket == bucket,
            BucketFile.path.in_([path_checked(path) for path in body.paths]),
        )
    ]


@router.get("/buckets/{namespace}/{name}/xet-read-token")
def read_token(namespace: str, name: str, user=Depends(get_optional_user)):
    bucket = get_bucket(namespace, name, user)
    return token_response(xet.bucket_scope(bucket), user)


@router.get("/buckets/{namespace}/{name}/xet-write-token")
def write_token(namespace: str, name: str, auth=Depends(get_current_user_or_admin)):
    user, admin = auth
    bucket = get_bucket(namespace, name, user, is_admin=admin)
    check_repo_write_permission(bucket, user, admin)
    return token_response(xet.bucket_scope(bucket), user, write=True)


def source_scope(operation, user, admin):
    if not operation.sourceRepoId or operation.sourceRepoId.count("/") != 1:
        raise HTTPException(400, "Invalid copy source")
    if operation.sourceRepoType == "bucket":
        source = get_bucket(*operation.sourceRepoId.split("/"), user, is_admin=admin)
        if (
            not BucketFile.select()
            .where(
                BucketFile.bucket == source, BucketFile.xet_hash == operation.xetHash
            )
            .exists()
        ):
            raise HTTPException(404, "File not found in source bucket")
        return xet.bucket_scope(source)
    source = Repository.get_or_none(
        Repository.repo_type == operation.sourceRepoType,
        Repository.full_id == operation.sourceRepoId,
    )
    if source is None:
        raise HTTPException(404, "Source repository not found")
    check_repo_read_permission(source, user, admin)
    if (
        not RepositoryXetBlob.select()
        .where(
            RepositoryXetBlob.repository == source,
            RepositoryXetBlob.xet_hash == operation.xetHash,
        )
        .exists()
    ):
        raise HTTPException(404, "File not found in source repository")
    return xet.repo_scope(source)


async def apply_batch_operation(bucket, operation, user, admin):
    path = path_checked(operation.path)
    resource = xet.bucket_scope(bucket)
    file_hash = operation.xetHash
    if operation.type in {"addFile", "copyFile"}:
        if not xet.valid_hash(file_hash):
            raise HTTPException(400, "Invalid file hash")
        source = (
            source_scope(operation, user, admin)
            if operation.type == "copyFile"
            else resource
        )
        content = await xet.content_info(source, file_hash)
        if not content:
            raise HTTPException(404, "Xet content not found")
        _, size = content
        if source != resource:
            try:
                file_hash = await run_in_threadpool(
                    xet.copy_content, source, resource, file_hash, size
                )
            except Exception as exc:
                raise HTTPException(503, "Xet copy failed") from exc
        content_type = operation.contentType or "application/octet-stream"
        if len(content_type) > 128 or not re.fullmatch(r"[\x20-\x7e]+", content_type):
            raise HTTPException(400, "Invalid content type")
    elif operation.type != "deleteFile":
        raise HTTPException(400, "Unsupported bucket operation")

    with bucket_transaction():
        current = get_bucket(
            bucket.namespace, bucket.name, user, lock=True, is_admin=admin
        )
        if current.storage_id != bucket.storage_id:
            raise HTTPException(409, "Bucket was replaced")
        check_repo_write_permission(current, user, admin)
        if operation.type == "deleteFile":
            BucketFile.delete().where(
                BucketFile.bucket == current, BucketFile.path == path
            ).execute()
            return
        now = datetime.now(timezone.utc)
        values = dict(
            xet_hash=file_hash,
            size=size,
            modified_at=utc(operation.mtime or now),
            uploaded_at=now,
            content_type=content_type,
        )
        BucketFile.insert(bucket=current, path=path, **values).on_conflict(
            conflict_target=[BucketFile.bucket, BucketFile.path], update=values
        ).execute()


@router.post("/buckets/{namespace}/{name}/batch")
async def batch(
    request: Request, namespace: str, name: str, auth=Depends(get_current_user_or_admin)
):
    user, admin = auth
    bucket = get_bucket(namespace, name, user, is_admin=admin)
    check_repo_write_permission(bucket, user, admin)
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 4 * 1024 * 1024:
            raise HTTPException(413, "Bucket batch metadata is too large")
        body.extend(chunk)
    try:
        operations = [
            Operation.model_validate_json(line)
            for line in body.splitlines()
            if line.strip()
        ]
    except ValidationError as exc:
        raise HTTPException(400, "Invalid bucket batch operation") from exc
    if len(operations) > 1000:
        raise HTTPException(413, "Too many bucket operations")
    failures = []
    for operation in operations:
        try:
            await apply_batch_operation(bucket, operation, user, admin)
        except HTTPException as exc:
            failures.append({"path": operation.path, "error": str(exc.detail)})
        except xet.StorageUnavailable as exc:
            failures.append({"path": operation.path, "error": str(exc)})
        except RepoReadDeniedError:
            failures.append(
                {"path": operation.path, "error": "Source repository not found"}
            )
    return JSONResponse(
        {"failed": failures},
        status_code=422 if failures and len(failures) == len(operations) else 200,
    )


@router.put("/buckets/{namespace}/{name}/upload/{path:path}")
async def upload_from_browser(
    request: Request,
    namespace: str,
    name: str,
    path: str,
    auth=Depends(get_current_user_or_admin),
):
    """Use native Xet on behalf of browsers running on an HTTP origin."""
    user, admin = auth
    bucket = get_bucket(namespace, name, user, is_admin=admin)
    check_repo_write_permission(bucket, user, admin)
    path_checked(path)
    with tempfile.NamedTemporaryFile() as payload:
        async for chunk in request.stream():
            await run_in_threadpool(payload.write, chunk)
        await run_in_threadpool(payload.flush)
        stage = "commit"
        try:
            file_hash = await run_in_threadpool(
                xet.upload_file,
                xet.bucket_scope(bucket),
                payload.name,
                isolate_staging=True,
            )
            stage = "register"
            await apply_batch_operation(
                bucket,
                Operation(
                    type="addFile",
                    path=path,
                    xetHash=file_hash,
                    contentType=request.headers.get("content-type"),
                ),
                user,
                admin,
            )
        except (xet.StorageUnavailable, OSError, RuntimeError) as exc:
            logger.error(
                f"Bucket upload failed during Xet {stage} for {bucket.full_id}: "
                f"{type(exc).__name__}"
            )
            raise HTTPException(503, "Unable to upload to Xet storage") from exc
    return {"ok": True}


@download_router.api_route(
    "/buckets/{namespace}/{name}/resolve/{path:path}", methods=["GET", "HEAD"]
)
def resolve(
    request: Request,
    namespace: str,
    name: str,
    path: str,
    user=Depends(get_optional_user),
):
    bucket = get_bucket(namespace, name, user)
    file = BucketFile.get_or_none(
        BucketFile.bucket == bucket, BucketFile.path == path_checked(path)
    )
    if file is None:
        raise HTTPException(
            404, "Bucket file not found", headers={"X-Error-Code": "EntryNotFound"}
        )
    refresh = f"{cfg.app.base_url.rstrip('/')}{cfg.app.api_base}/buckets/{bucket.full_id}/xet-read-token"
    headers = {
        "ETag": f'"{file.xet_hash}"',
        "X-Xet-Hash": file.xet_hash,
        "X-Xet-Refresh-Route": refresh,
        "X-Linked-Size": str(file.size),
        "Content-Length": str(file.size),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(path.rsplit('/', 1)[-1], safe='')}",
    }
    if request.method == "HEAD":
        return Response(headers=headers, media_type=file.content_type)
    start, end, status = 0, file.size, 200
    if raw_range := request.headers.get("range"):
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", raw_range)
        if match:
            first, last = match.groups()
            if first:
                start = int(first)
                end = min(file.size, int(last) + 1) if last else file.size
            elif last:
                start = max(0, file.size - int(last))
        if not match or not (first or last) or start >= end:
            raise HTTPException(
                416,
                "Range not satisfiable",
                headers={"Content-Range": f"bytes */{file.size}"},
            )
        status = 206
        headers.update(
            {
                "Content-Range": f"bytes {start}-{end-1}/{file.size}",
                "Content-Length": str(end - start),
            }
        )
    return StreamingResponse(
        xet.stream_content(
            xet.bucket_scope(bucket), file.xet_hash, file.size, start, end
        ),
        status_code=status,
        headers=headers,
        media_type=file.content_type,
    )
