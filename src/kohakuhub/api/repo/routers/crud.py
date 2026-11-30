"""Repository CRUD operations (create, delete, move)."""

import asyncio
import json
import re
import uuid
from contextlib import AsyncExitStack
from typing import Literal, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from huggingface_hub.utils import HFValidationError, validate_repo_id
from pydantic import BaseModel

from kohakuhub.config import cfg
from kohakuhub.infrastructure.write_guard import publication_guard
from kohakuhub.async_utils import run_in_s3_executor
from kohakuhub.application.dataset_addresses import record_move, storage_name
from kohakuhub.db import (
    DatasetCopy,
    File,
    Repository,
    StagingUpload,
    User,
    db,
    init_db,
)
from kohakuhub.db_operations import (
    get_file,
    get_organization,
    get_repository,
    should_use_lfs,
)
from kohakuhub.logger import get_logger
from kohakuhub.auth.dependencies import get_current_user, get_current_user_or_admin
from kohakuhub.auth.permissions import (
    check_namespace_permission,
    check_repo_delete_permission,
)
from kohakuhub.utils.lakefs import get_lakefs_client, lakefs_repo_name
from kohakuhub.utils.s3 import copy_s3_folder, delete_objects_with_prefix, get_s3_client
from kohakuhub.lakefs_rest_client import StagingLocation, StagingMetadata
from kohakuhub.api.repo.utils.hf import (
    HFErrorCode,
    hf_error_response,
    hf_repo_not_found,
    hf_server_error,
    is_lakefs_not_found_error,
)
from kohakuhub.application.storage_accounting import (
    calculate_repository_storage,
    check_quota,
    increment_storage,
    update_repository_storage,
)
from kohakuhub.application.lfs_gc import cleanup_repository_storage
from kohakuhub.infrastructure import xet
from kohakuhub.api.fallback.cache import get_cache as get_fallback_cache
from kohakuhub.api.validation import normalize_name

logger = get_logger("REPO")
router = APIRouter()

RepoType = Literal["model", "dataset", "space"]


def _repo_exists_response(
    repo_type: str,
    full_id: str,
    *,
    message: Optional[str] = None,
) -> Response:
    """Build the 409 response emitted when a repo already exists.

    `huggingface_hub.HfApi.create_repo(..., exist_ok=True)` swallows the 409 but
    immediately calls `r.json()["url"]` to build the returned `RepoUrl`, so the
    response body must be a JSON object containing a `url` field. The X-Error-*
    headers are preserved so clients following HF's header-based error protocol
    still get a structured error code.
    """
    body_message = message or f"Repository {full_id} already exists"
    header_message = body_message if body_message.isascii() else "Repository already exists"
    body = json.dumps(
        {
            "url": f"{cfg.app.base_url}/{repo_type}s/{full_id}",
            "repo_id": full_id,
            "error": body_message,
        }
    )
    return Response(
        status_code=409,
        content=body,
        media_type="application/json",
        headers={
            "X-Error-Code": HFErrorCode.REPO_EXISTS,
            "X-Error-Message": header_message,
        },
    )


class CreateRepoPayload(BaseModel):
    """Payload for repository creation.

    Accepts the two on-the-wire shapes ``huggingface_hub`` clients use:

    * ``huggingface_hub<1`` sends ``{"private": true}`` directly.
    * ``huggingface_hub>=1.x`` resolves ``private=True`` into
      ``{"visibility": "private"}`` and no longer sends the legacy
      ``private`` field. The same dual-shape handling lives in the
      ``update_repo_settings`` payload (commit 19c2a5c); this mirror
      keeps the create endpoint compatible with both client versions.
    """

    type: RepoType = "model"
    name: str
    organization: Optional[str] = None
    private: Optional[bool] = None
    visibility: Optional[str] = None
    sdk: Optional[str] = None


def _is_lakefs_namespace_in_use_error(error: Exception, storage_namespace: str) -> bool:
    """Return True only for the exact LakeFS namespace-in-use error we can heal safely."""
    error_text = str(error)
    lowered = error_text.lower()
    return all(
        (
            "storage namespace already in use" in lowered,
            storage_namespace in error_text,
            "_lakefs/dummy" in error_text,
        )
    )


def _has_only_internal_lakefs_markers(
    keys: list[str], repo_prefix: str, allow_empty: bool = False
) -> bool:
    """Allow cleanup only when all sampled objects are LakeFS internal markers."""
    if not keys:
        return allow_empty

    normalized_prefix = repo_prefix.rstrip("/") + "/"
    for key in keys:
        if not key.startswith(normalized_prefix):
            return False

        relative_key = key[len(normalized_prefix) :]
        if not relative_key.startswith("_lakefs/"):
            return False

    return True


async def _list_repo_namespace_keys(repo_prefix: str, max_keys: int = 20) -> list[str]:
    """List a small sample of objects under the exact repo namespace for safety checks."""

    def _list() -> list[str]:
        s3 = get_s3_client()
        response = s3.list_objects_v2(
            Bucket=cfg.s3.bucket, Prefix=repo_prefix, MaxKeys=max_keys
        )
        return [obj["Key"] for obj in response.get("Contents", [])]

    return await run_in_s3_executor(_list)


async def _delete_exact_repo_dummy_marker(repo_prefix: str) -> bool:
    """Delete the exact LakeFS dummy marker for a repo namespace."""

    def _delete() -> bool:
        s3 = get_s3_client()
        key = f"{repo_prefix}_lakefs/dummy"
        try:
            s3.delete_object(Bucket=cfg.s3.bucket, Key=key)
            logger.warning(f"Deleted exact orphan dummy marker: {key}")
            return True
        except Exception as e:
            logger.warning(f"Failed to delete exact orphan dummy marker {key}: {e}")
            return False

    return await run_in_s3_executor(_delete)


async def _cleanup_orphan_namespace_if_safe(
    client, lakefs_repo: str, allow_empty_internal_marker: bool = False
) -> bool:
    """Delete an orphan namespace only if it is provably the current repo's internal residue."""
    try:
        if await client.repository_exists(lakefs_repo):
            logger.warning(
                f"Skip orphan cleanup for {lakefs_repo}: LakeFS repository still exists"
            )
            return False
    except Exception as e:
        logger.warning(
            f"Failed to verify LakeFS repository existence for {lakefs_repo}: {e}"
        )
        return False

    repo_prefix = f"{lakefs_repo}/"
    sample_keys = await _list_repo_namespace_keys(repo_prefix)
    if not _has_only_internal_lakefs_markers(
        sample_keys,
        repo_prefix,
        allow_empty=allow_empty_internal_marker,
    ):
        logger.warning(
            f"Skip orphan cleanup for {lakefs_repo}: namespace contains non-internal objects; "
            f"sample_keys={sample_keys[:10]}"
        )
        return False

    if not sample_keys and allow_empty_internal_marker:
        logger.warning(
            f"Proceed orphan cleanup for {lakefs_repo}: LakeFS reported only internal marker conflict "
            f"but S3 listing returned no visible objects; deleting exact prefix {repo_prefix}"
        )
        return await _delete_exact_repo_dummy_marker(repo_prefix)

    deleted_count = await delete_objects_with_prefix(cfg.s3.bucket, repo_prefix)
    logger.warning(
        f"Auto-cleaned orphan namespace for {lakefs_repo}: deleted {deleted_count} object(s) under {repo_prefix}"
    )
    return deleted_count > 0


def _resolve_create_repo_private(payload: CreateRepoPayload) -> bool:
    """Collapse ``private`` and ``visibility`` into a single bool.

    Mirrors the resolution used by ``update_repo_settings`` so the create
    endpoint is compatible with both ``huggingface_hub<1`` (sends
    ``private``) and ``huggingface_hub>=1.x`` (sends ``visibility``).
    Explicit ``private`` takes precedence; ``visibility`` is only consulted
    when ``private`` was not sent. Defaults to public when neither is set.
    """
    if payload.private is not None:
        return bool(payload.private)
    if payload.visibility is None:
        return False
    if payload.visibility == "private":
        return True
    if payload.visibility == "public":
        return False
    raise HTTPException(
        400,
        detail={
            "error": (
                "Unsupported repository visibility. "
                "Only 'public' and 'private' are supported."
            )
        },
    )


@router.post("/repos/create")
async def create_repo(
    payload: CreateRepoPayload, user: User = Depends(get_current_user)
):
    """Create a new repository.

    Args:
        payload: Repository creation parameters
        user: Current authenticated user

    Returns:
        Created repository information
    """
    logger.info(
        f"Creating repository: {payload.organization or user.username}/{payload.name}"
    )
    resolved_private = _resolve_create_repo_private(payload)
    namespace = payload.organization or user.username

    # Check if user has permission to use this namespace
    check_namespace_permission(namespace, user)

    full_id = f"{namespace}/{payload.name}"
    lakefs_repo = lakefs_repo_name(payload.type, full_id)

    async with publication_guard(-1, lakefs_repo), publication_guard(-2, namespace):
        from kohakuhub.db import CleanupTask

        if (
            payload.type == "dataset"
            and lakefs_repo_name(payload.type, full_id) != lakefs_repo
        ):
            raise HTTPException(409, "Repository storage changed; retry later")

        if DatasetCopy.get_or_none(DatasetCopy.storage_repo == lakefs_repo):
            raise HTTPException(409, "Repository copy is pending; retry later")

        if (
            CleanupTask.select()
            .where(
                (CleanupTask.repo_type == payload.type)
                & (
                    (CleanupTask.full_id == full_id)
                    | (CleanupTask.storage_repo == lakefs_repo)
                )
                & CleanupTask.state.not_in(["completed", "cancelled"])
            )
            .exists()
        ):
            raise HTTPException(
                409, detail="Repository physical cleanup is pending; retry later"
            )

        # Check for exact match.
        # `huggingface_hub` only honors `exist_ok=True` when the server returns 409 (see
        # HfApi.create_repo in huggingface_hub/hf_api.py). Additionally, after the 409 is
        # caught the client unconditionally parses the response body as JSON to build the
        # returned RepoUrl (`d = r.json(); RepoUrl(d["url"], ...)`), so the body cannot be
        # empty — it must include a `url` field even though the error info also lives in
        # X-Error-* headers per HF's header-based error protocol.
        existing_repo = get_repository(payload.type, namespace, payload.name)
        if existing_repo or (payload.type == "dataset" and storage_name(full_id)):
            return _repo_exists_response(payload.type, full_id)

        # Check for normalized name conflicts
        normalized = normalize_name(payload.name)
        all_repos = Repository.select().where(
            (Repository.repo_type == payload.type) & (Repository.namespace == namespace)
        )
        for repo in all_repos:
            if normalize_name(repo.name) == normalized:
                conflict_full_id = f"{namespace}/{repo.name}"
                return _repo_exists_response(
                    payload.type,
                    conflict_full_id,
                    message=f"Repository name conflicts with existing repository: {repo.name}",
                )

        # Create LakeFS repository
        client = get_lakefs_client()
        storage_namespace = f"s3://{cfg.s3.bucket}/{lakefs_repo}"

        try:
            await client.create_repository(
                name=lakefs_repo,
                storage_namespace=storage_namespace,
                default_branch="main",
            )
        except Exception as e:
            namespace_in_use = _is_lakefs_namespace_in_use_error(e, storage_namespace)
            logger.warning(
                f"LakeFS create_repository failed for {full_id}; "
                f"namespace_in_use_recoverable={namespace_in_use}; error={e}"
            )

            if namespace_in_use:
                cleaned = await _cleanup_orphan_namespace_if_safe(
                    client,
                    lakefs_repo,
                    allow_empty_internal_marker=True,
                )
                logger.warning(
                    f"Orphan namespace cleanup result for {lakefs_repo}: cleaned={cleaned}"
                )
                if cleaned:
                    try:
                        await client.create_repository(
                            name=lakefs_repo,
                            storage_namespace=storage_namespace,
                            default_branch="main",
                        )
                    except Exception as retry_error:
                        logger.exception(
                            f"LakeFS repository creation retry failed for {full_id}",
                            retry_error,
                        )
                        return hf_server_error(
                            f"LakeFS repository creation failed: {str(retry_error)}"
                        )
                else:
                    logger.exception(
                        f"LakeFS repository creation failed for {full_id}", e
                    )
                    return hf_server_error(
                        f"LakeFS repository creation failed: {str(e)}"
                    )
            else:
                logger.exception(f"LakeFS repository creation failed for {full_id}", e)
                return hf_server_error(f"LakeFS repository creation failed: {str(e)}")

        # Store in database for listing/metadata
        Repository.get_or_create(
            repo_type=payload.type,
            namespace=namespace,
            name=payload.name,
            full_id=full_id,
            defaults={
                "private": resolved_private,
                "owner": get_organization(namespace) or user,
                "created_by": user,
            },
        )

        # Strict-freshness invalidation (#79): a fallback ghost binding for
        # this repo (written before the local repo existed) must be evicted
        # so a future ``with_repo_fallback`` 404 path cannot resurrect a
        # stale upstream binding for the now-occupied namespace slot.
        # ``invalidate_repo`` also bumps ``repo_gens[(rt, ns, name)]`` so
        # any fallback probe currently in flight has its ``safe_set``
        # rejected.
        get_fallback_cache().invalidate_repo(payload.type, namespace, payload.name)

        return {
            "url": f"{cfg.app.base_url}/{payload.type}s/{full_id}",
            "repo_id": full_id,
        }


class DuplicateDatasetPayload(BaseModel):
    repository: str
    visibility: Literal["public", "private"] | None = None
    private: bool | None = None
    revision: str = "main"


@router.post("/datasets/{namespace}/{name}/duplicate")
async def duplicate_dataset_route(
    namespace: str, name: str, payload: DuplicateDatasetPayload,
    user: User = Depends(get_current_user),
):
    from kohakuhub.application.dataset_copy import duplicate_dataset
    from kohakuhub.auth.permissions import check_repo_read_permission
    source = get_repository("dataset", namespace, name)
    if source is None:
        return hf_repo_not_found(f"{namespace}/{name}", "dataset")
    check_repo_read_permission(source, user)
    try:
        validate_repo_id(payload.repository)
    except HFValidationError as exc:
        raise HTTPException(400, "目标数据集名称无效") from exc
    if "/" not in payload.repository:
        raise HTTPException(400, "目标数据集需要指定所有者")
    if payload.visibility is not None and payload.private is not None:
        raise HTTPException(400, "请只指定一种可见性参数")
    if not re.fullmatch(r"[\w./-]{1,255}", payload.revision) or any(
        segment in {"", ".", ".."} for segment in payload.revision.split("/")
    ):
        raise HTTPException(400, "源数据集版本无效")
    target_namespace, target_name = payload.repository.split("/")
    private = payload.private if payload.visibility is None else payload.visibility == "private"
    try:
        target = await duplicate_dataset(
            user, source, target_namespace, target_name, private, payload.revision
        )
    except HTTPException as exc:
        if exc.status_code == 409:
            return _repo_exists_response("dataset", payload.repository, message=exc.detail)
        raise
    except (TimeoutError, httpx.HTTPError, xet.StorageUnavailable) as exc:
        logger.warning(f"Dataset duplication unavailable: {type(exc).__name__}")
        raise HTTPException(503, "数据集存储暂时不可用，请稍后重试") from exc
    get_fallback_cache().invalidate_repo("dataset", target.namespace, target.name)
    return {
        "url": f"{cfg.app.base_url}/datasets/{target.full_id}",
        "repo_id": target.full_id,
        "filesCopyPending": False,
    }


class DeleteRepoPayload(BaseModel):
    """Payload for repository deletion."""

    type: RepoType = "model"
    name: str
    organization: Optional[str] = None
    sdk: Optional[str] = None


@router.delete("/repos/delete")
async def delete_repo(
    payload: DeleteRepoPayload,
    auth: tuple[User | None, bool] = Depends(get_current_user_or_admin),
):
    """Delete a repository. (NOTE: This is IRREVERSIBLE)

    Accepts both user authentication and admin token (X-Admin-Token header).

    Args:
        name: Repository name.
        organization: Organization name (optional, defaults to user namespace).
        type: Repository type.
        auth: Tuple of (user, is_admin) from authentication

    Returns:
        Success message or error response.
    """
    user, is_admin = auth
    repo_type = payload.type

    # Determine namespace
    if is_admin:
        # Admin must specify organization (no default namespace)
        if not payload.organization:
            raise HTTPException(400, detail="Admin must specify organization parameter")
        namespace = payload.organization
    else:
        namespace = payload.organization or user.username

    full_id = f"{namespace}/{payload.name}"
    lakefs_repo = lakefs_repo_name(repo_type, full_id)

    async with publication_guard(-1, lakefs_repo):
        # 1. Check if repository exists in database
        repo_row = get_repository(repo_type, namespace, payload.name)

        if not repo_row:
            return hf_repo_not_found(full_id, repo_type)

        # 2. Check if user has permission to delete this repository (admin bypasses)
        check_repo_delete_permission(repo_row, user, is_admin=is_admin)

        if (
            repo_type == "dataset"
            and lakefs_repo_name(repo_type, full_id) != lakefs_repo
        ):
            raise HTTPException(409, "Repository storage changed; retry later")

        from kohakuhub.application.cleanup import prepare_cleanup, run_cleanup

        task = prepare_cleanup(repo_row, lakefs_repo, user)

        # 3. Delete LakeFS repository metadata first to avoid leaving orphan repos behind.
        client = get_lakefs_client()
        try:
            # Note: Deleting a LakeFS repo is generally fast as it only deletes metadata
            await client.delete_repository(repository=lakefs_repo, force=True)
            logger.success(f"Successfully deleted LakeFS repository: {lakefs_repo}")
        except Exception as e:
            # LakeFS returns 404 if repo doesn't exist, which is fine
            if not is_lakefs_not_found_error(e):
                # If LakeFS deletion fails for other reasons, fail the whole operation
                task.state = "cancelled"
                task.error = type(e).__name__
                task.save()
                logger.exception(f"LakeFS repository deletion failed for {lakefs_repo}", e)
                return hf_server_error(f"LakeFS repository deletion failed: {str(e)}")
            logger.info(f"LakeFS repository {lakefs_repo} not found/already deleted (OK)")

        # 5. Delete related metadata from database (CASCADE will handle related records)
        try:
            with db.atomic():
                # ForeignKey CASCADE will automatically delete:
                # - All files (File.repository)
                # - All commits (Commit.repository)
                # - All staging uploads (StagingUpload.repository)
                # - All LFS history (LFSObjectHistory.repository)
                repo_row.delete_instance()
            logger.success(f"Successfully deleted database records for: {full_id}")
        except Exception as e:
            logger.exception(f"Database deletion failed for {full_id}", e)
            return hf_server_error(f"Database deletion failed for {full_id}: {str(e)}")

    await run_cleanup(task)

    # Strict-freshness invalidation (#79): the local repo is gone so
    # subsequent reads will pass through ``with_repo_fallback`` to the
    # chain. Wipe any stale fallback binding for this repo (across all
    # user buckets) and bump ``repo_gens`` so any in-flight probe's
    # cache write is rejected. Without this, a ghost binding written
    # earlier (when the repo was absent) could be resurrected within
    # the cache TTL window.
    get_fallback_cache().invalidate_repo(repo_type, namespace, payload.name)

    # 6. Return success response (200 OK with a simple message)
    # HuggingFace Hub delete_repo returns a simple 200 OK.
    from fastapi.responses import JSONResponse

    return JSONResponse(
        {
            "message": f"Repository '{full_id}' of type '{repo_type}' deleted.",
            "cleanup": {"id": task.task_id, "state": task.state},
        },
        headers={"X-Cleanup-State": task.state, "X-Cleanup-Id": task.task_id},
    )


@router.get("/repos/cleanup/{task_id}")
async def repository_cleanup_status(task_id: str, user=Depends(get_current_user)):
    from kohakuhub.db import CleanupTask

    task = CleanupTask.get_or_none(CleanupTask.task_id == task_id)
    if task is None:
        raise HTTPException(404, detail="Cleanup task not found")
    if task.requested_by_id != user.id:
        check_namespace_permission(task.full_id.split("/")[0], user)
    return {"id": task.task_id, "state": task.state, "attempts": task.attempts}


class MoveRepoPayload(BaseModel):
    """Payload for repository move/rename."""

    fromRepo: str  # format: "namespace/repo-name"
    toRepo: str  # format: "namespace/repo-name"
    type: str = "model"


class SquashRepoPayload(BaseModel):
    """Payload for repository squashing (clear history)."""

    repo: str  # format: "namespace/repo-name"
    type: str = "model"


async def _migrate_lakefs_repository(repo_type: str, from_id: str, to_id: str) -> None:
    """Migrate LakeFS repository with proper LFS handling using File table.

    Strategy:
    1. Get list of all objects with metadata from old repo
    2. Query File table to determine LFS status (source of truth)
    3. Create new LakeFS repo
    4. For each object:
       - LFS files (File.lfs=True): Link to SAME global lfs/ address (no duplication)
       - Regular files (File.lfs=False): Download and re-upload to new repo
    5. Commit all staged/uploaded objects
    6. Delete old LakeFS repo and old S3 folder

    This prevents LFS duplication and handles dynamic LFS rules correctly.

    Args:
        repo_type: Repository type (model/dataset/space)
        from_id: Source repository ID (namespace/name)
        to_id: Target repository ID (namespace/name)

    Raises:
        HTTPException: If migration fails
    """
    from_lakefs_repo = lakefs_repo_name(repo_type, from_id)
    to_lakefs_repo = lakefs_repo_name(repo_type, to_id)

    if from_lakefs_repo == to_lakefs_repo:
        # No migration needed (e.g., just renaming within namespace)
        return

    # Get source repository object for File table queries
    from_parts = from_id.split("/", 1)
    from_namespace, from_name = from_parts
    from_repo = get_repository(repo_type, from_namespace, from_name)

    if not from_repo:
        raise HTTPException(
            status_code=404,
            detail={"error": f"Source repository {from_id} not found"},
        )

    client = get_lakefs_client()
    from_s3_prefix = f"{from_lakefs_repo}/"

    try:
        # 1. Get list of all objects with metadata from old repo
        logger.info(f"Listing objects in {from_lakefs_repo}")
        objects_to_migrate = []
        after = ""
        has_more = True

        while has_more:
            result = await client.list_objects(
                repository=from_lakefs_repo,
                ref="main",
                delimiter="",
                amount=1000,
                after=after,
            )

            for obj in result["results"]:
                if obj["path_type"] == "object":
                    objects_to_migrate.append(obj)

            if result.get("pagination") and result["pagination"].get("has_more"):
                after = result["pagination"]["next_offset"]
                has_more = True
            else:
                has_more = False

        logger.info(f"Found {len(objects_to_migrate)} object(s) to migrate")

        # 2. Create new LakeFS repository
        storage_namespace = f"s3://{cfg.s3.bucket}/{to_lakefs_repo}"
        await client.create_repository(
            name=to_lakefs_repo,
            storage_namespace=storage_namespace,
            default_branch="main",
        )
        logger.info(f"Created new LakeFS repository: {to_lakefs_repo}")

        # 3. Process each object using File table to determine LFS status
        lfs_count = 0
        regular_count = 0

        for obj in objects_to_migrate:
            obj_path = obj["path"]
            size_bytes = obj.get("size_bytes", 0)

            # Query File table to get LFS status (source of truth)
            # This handles dynamic LFS rules and ensures consistency
            file_record = get_file(from_repo, obj_path)

            # Determine if file is LFS:
            # - Primary: Use File table record if exists (handles dynamic rules)
            # - Fallback: Use repo-specific LFS rules (size + suffix)
            if file_record:
                is_lfs = file_record.lfs
                logger.debug(
                    f"File {obj_path}: LFS={is_lfs} from File table "
                    f"(size={size_bytes}, db_lfs={file_record.lfs})"
                )
            else:
                # Fallback to repo-specific LFS rules if File record doesn't exist
                is_lfs = should_use_lfs(from_repo, obj_path, size_bytes)
                logger.warning(
                    f"File {obj_path}: No File record, using repo LFS rules "
                    f"(size={size_bytes}, is_lfs={is_lfs})"
                )

            if is_lfs and not obj.get("metadata") and xet.supports_repo(from_repo):
                obj = await client.stat_object(
                    repository=from_lakefs_repo, ref="main", path=obj_path
                )
            try:
                if is_lfs:
                    # LFS file: Link to SAME global lfs/ address (no copy/upload)
                    # LFS files are stored at: s3://bucket/lfs/{sha[:2]}/{sha[2:4]}/{sha}
                    # They are shared across ALL repositories
                    staging_metadata = StagingMetadata(
                        staging=StagingLocation(
                            physical_address=obj["physical_address"]
                        ),
                        checksum=obj["checksum"],
                        size_bytes=size_bytes,
                        user_metadata=obj.get("metadata") or {},
                    )

                    await client.link_physical_address(
                        repository=to_lakefs_repo,
                        branch="main",
                        path=obj_path,
                        staging_metadata=staging_metadata,
                    )
                    lfs_count += 1
                    logger.debug(f"Linked LFS file: {obj_path} ({size_bytes} bytes)")

                else:
                    # Regular file: Download and re-upload to new repo's data folder
                    # Each repo has its own copy in: s3://bucket/{repo}/data/...
                    content = await client.get_object(
                        repository=from_lakefs_repo,
                        ref="main",
                        path=obj_path,
                    )

                    await client.upload_object(
                        repository=to_lakefs_repo,
                        branch="main",
                        path=obj_path,
                        content=content,
                        force=True,
                    )
                    regular_count += 1
                    logger.debug(
                        f"Uploaded regular file: {obj_path} ({size_bytes} bytes)"
                    )

                if (lfs_count + regular_count) % 10 == 0:
                    logger.info(
                        f"Migrated {lfs_count + regular_count}/{len(objects_to_migrate)} objects "
                        f"({lfs_count} LFS, {regular_count} regular)..."
                    )

            except Exception as e:
                if xet.is_native_reference(obj):
                    raise
                logger.warning(f"Failed to migrate object {obj_path}: {e}")
                # Continue with other objects

        logger.success(
            f"Migrated {lfs_count + regular_count} object(s): "
            f"{lfs_count} LFS linked, {regular_count} regular uploaded"
        )

        # 4. Commit all staged/uploaded objects
        if lfs_count + regular_count > 0:
            await client.commit(
                repository=to_lakefs_repo,
                branch="main",
                message=f"Repository moved from {from_id} to {to_id}",
            )
            logger.success("Committed all objects to new repository")

        # 5. Delete old LakeFS repository
        try:
            await client.delete_repository(repository=from_lakefs_repo, force=True)
            logger.info(f"Deleted old LakeFS repository: {from_lakefs_repo}")
        except Exception as e:
            if not is_lakefs_not_found_error(e):
                logger.warning(f"Failed to delete old LakeFS repo: {e}")

        # 6. Delete old S3 folder to free up the name
        deleted_count = await delete_objects_with_prefix(cfg.s3.bucket, from_s3_prefix)
        logger.success(f"Deleted {deleted_count} object(s) from old S3 prefix")

        logger.success(
            f"Successfully migrated repository from {from_lakefs_repo} to {to_lakefs_repo}"
        )

    except Exception as e:
        # Clean up on failure
        logger.exception(f"LakeFS repository migration failed: {e}")

        # Try to delete new LakeFS repo if it was created
        try:
            await client.delete_repository(repository=to_lakefs_repo, force=True)
            logger.info(f"Cleaned up new LakeFS repo: {to_lakefs_repo}")
        except Exception:
            pass

        raise HTTPException(
            status_code=500,
            detail={
                "error": f"Failed to migrate repository: {str(e)}",
            },
        )


def _update_repository_database_records(
    repo_row: Repository,
    from_id: str,
    to_id: str,
    from_namespace: str,
    to_namespace: str,
    to_name: str,
    moving_namespace: bool,
    repo_size: int,
    preserve_quota: bool = True,
) -> None:
    """Update database records for repository move (must be called within db.atomic()).

    Args:
        repo_row: Repository database record
        from_id: Source repository ID
        to_id: Target repository ID
        from_namespace: Source namespace
        to_namespace: Target namespace
        to_name: Target repository name
        moving_namespace: Whether namespace is changing
        repo_size: Repository size in bytes
        preserve_quota: Whether to preserve repository quota settings (default: True)
    """
    # Preserve current quota settings before update
    # NOTE: When moving to different namespace, reset quota to inherit from new namespace
    # When staying in same namespace (rename/squash), preserve quota settings
    if preserve_quota and not moving_namespace:
        current_quota_bytes = repo_row.quota_bytes
        current_used_bytes = repo_row.used_bytes
    else:
        # Reset quota when moving to different namespace
        current_quota_bytes = None
        current_used_bytes = repo_row.used_bytes  # Keep usage tracking

    # Update repository record
    Repository.update(
        namespace=to_namespace,
        name=to_name,
        full_id=to_id,
        quota_bytes=current_quota_bytes,
        used_bytes=current_used_bytes,
    ).where(Repository.id == repo_row.id).execute()
    from kohakuhub.application.discovery import queue_discovery

    queue_discovery(Repository.get_by_id(repo_row.id))

    # NOTE: File and StagingUpload records don't need updating!
    # They use ForeignKey to Repository.id (which doesn't change on move).
    # Only Repository.namespace, Repository.name, Repository.full_id change.

    # Update storage quotas if namespace changed
    if moving_namespace and repo_size > 0:
        # Check if source namespace is an organization
        source_org = get_organization(from_namespace)
        is_source_org = source_org is not None

        # Check if target namespace is an organization
        target_org = get_organization(to_namespace)
        is_target_org = target_org is not None

        # Decrement from source namespace
        increment_storage(
            namespace=from_namespace,
            bytes_delta=-repo_size,
            is_private=repo_row.private,
            is_org=is_source_org,
        )

        # Increment to target namespace
        increment_storage(
            namespace=to_namespace,
            bytes_delta=repo_size,
            is_private=repo_row.private,
            is_org=is_target_org,
        )

        logger.info(
            f"Updated storage quotas: {from_namespace} -{repo_size:,} bytes, "
            f"{to_namespace} +{repo_size:,} bytes"
        )


@router.post("/repos/move")
async def move_repo(
    payload: MoveRepoPayload,
    auth: tuple[User | None, bool] = Depends(get_current_user_or_admin),
):
    """Move/rename a repository. Dataset moves preserve commit history and historical read addresses.

    Matches HuggingFace Hub API: POST /api/repos/move
    Accepts both user authentication and admin token (X-Admin-Token header).

    Args:
        payload: Move parameters
        auth: Tuple of (user, is_admin) from authentication

    Returns:
        Success message with new URL
    """
    user, is_admin = auth
    from_id = payload.fromRepo
    to_id = payload.toRepo
    repo_type = payload.type

    if repo_type == "bucket" and cfg.xet.enabled:
        from kohakuhub.api.buckets import move_bucket

        return move_bucket(from_id, to_id, user, is_admin)

    # Parse IDs
    from_parts = from_id.split("/", 1)
    to_parts = to_id.split("/", 1)

    if len(from_parts) != 2:
        return hf_error_response(
            400, HFErrorCode.INVALID_REPO_ID, "Invalid source repository ID"
        )
    if len(to_parts) != 2:
        return hf_error_response(
            400, HFErrorCode.INVALID_REPO_ID, "Invalid destination repository ID"
        )

    from_lakefs_repo = lakefs_repo_name(repo_type, from_id)
    to_lakefs_repo = lakefs_repo_name(repo_type, to_id)
    async with AsyncExitStack() as locks:
        for key in sorted({from_lakefs_repo, to_lakefs_repo}):
            await locks.enter_async_context(publication_guard(-1, key))
        if repo_type == "dataset" and (
            lakefs_repo_name(repo_type, from_id) != from_lakefs_repo
            or lakefs_repo_name(repo_type, to_id) != to_lakefs_repo
        ):
            raise HTTPException(409, "Repository storage changed; retry later")
        if DatasetCopy.get_or_none(DatasetCopy.storage_repo == to_lakefs_repo):
            raise HTTPException(409, "Repository copy is pending; retry later")
        return await _move_repo_locked(repo_type, from_id, to_id, from_lakefs_repo, user, is_admin)


async def _move_repo_locked(repo_type, from_id, to_id, from_lakefs_repo, user, is_admin):
    from_namespace, from_name = from_id.split("/", 1)
    to_namespace, to_name = to_id.split("/", 1)
    # Check if source repository exists
    repo_row = get_repository(repo_type, from_namespace, from_name)
    if not repo_row:
        return hf_repo_not_found(from_id, repo_type)

    # Check permissions (admin bypasses)
    check_repo_delete_permission(repo_row, user, is_admin=is_admin)
    check_namespace_permission(to_namespace, user, is_admin=is_admin)

    # Check if destination already exists. See `_repo_exists_response` for why the
    # response includes a JSON body as well as X-Error-* headers.
    existing = get_repository(repo_type, to_namespace, to_name)
    if existing:
        return _repo_exists_response(repo_type, to_id)

    # Check storage quota (only for users, admin bypasses)
    repo_size = 0
    moving_namespace = from_namespace != to_namespace

    if moving_namespace and not is_admin:
        logger.info(
            f"Checking storage quota for moving {from_id} to {to_namespace} namespace"
        )

        # Calculate repository storage size
        repo_storage = await calculate_repository_storage(repo_row)
        repo_size = repo_storage["total_bytes"]

        # Check if target namespace is an organization
        target_org = get_organization(to_namespace)
        is_target_org = target_org is not None

        # Check quota for the target namespace based on repository privacy
        allowed, error_msg = check_quota(
            namespace=to_namespace,
            additional_bytes=repo_size,
            is_private=repo_row.private,
            is_org=is_target_org,
        )

        if not allowed:
            logger.warning(
                f"Quota check failed for moving {from_id} to {to_namespace}: {error_msg}"
            )
            raise HTTPException(
                status_code=400,
                detail={
                    "error": error_msg,
                    "repo_size_bytes": repo_size,
                },
            )

        logger.info(
            f"Quota check passed for moving {from_id} to {to_namespace} "
            f"(repo size: {repo_size:,} bytes)"
        )

    if repo_type == "dataset":
        from kohakuhub.db import DatasetAddress
        address = DatasetAddress.get_or_none(DatasetAddress.full_id == to_id)
        if address and address.repository_id != repo_row.id:
            return _repo_exists_response(repo_type, to_id)
        with db.atomic():
            record_move(repo_row, from_id, to_id, from_lakefs_repo)
            _update_repository_database_records(repo_row, from_id, to_id, from_namespace, to_namespace,
                                                to_name, moving_namespace, repo_size)
        cache = get_fallback_cache()
        cache.invalidate_repo(repo_type, from_namespace, from_name)
        cache.invalidate_repo(repo_type, to_namespace, to_name)
        return {"success": True, "url": f"{cfg.app.base_url}/datasets/{to_id}",
                "message": f"Repository moved from {from_id} to {to_id}"}

    # Migrate LakeFS repository FIRST (before updating DB)
    # This ensures File table queries use correct from_id
    await _migrate_lakefs_repository(
        repo_type=repo_type,
        from_id=from_id,
        to_id=to_id,
    )

    # Update database records AFTER successful LakeFS migration
    with db.atomic():
        _update_repository_database_records(
            repo_row=repo_row,
            from_id=from_id,
            to_id=to_id,
            from_namespace=from_namespace,
            to_namespace=to_namespace,
            to_name=to_name,
            moving_namespace=moving_namespace,
            repo_size=repo_size,
        )

    # Clean up old S3 storage after successful migration
    # Note: Migration already deleted the old LakeFS repo, but S3 data remains
    # We need to clean up the S3 folder and unreferenced LFS objects
    try:
        cleanup_stats = await cleanup_repository_storage(
            repo_type=repo_type,
            namespace=from_namespace,
            name=from_name,
            lakefs_repo=from_lakefs_repo,
        )
        logger.info(
            f"S3 cleanup for moved repo {from_id}: "
            f"{cleanup_stats['repo_objects_deleted']} repo objects, "
            f"{cleanup_stats['lfs_objects_deleted']} LFS objects deleted"
        )
    except Exception as e:
        # S3 cleanup failure is non-fatal - repository is already moved successfully
        logger.warning(f"S3 cleanup failed for {from_id} (non-fatal): {e}")

    # Strict-freshness invalidation (#79): both ids change occupancy.
    # The old id transitions from "local-occupied" to "fallback-eligible";
    # any prior fallback binding for it must not survive. The new id
    # transitions from "potentially-fallback-eligible" to "local-occupied";
    # any ghost binding for the new id must be cleared so a later
    # delete-after-rename cannot resurrect the ghost.
    cache = get_fallback_cache()
    cache.invalidate_repo(repo_type, from_namespace, from_name)
    cache.invalidate_repo(repo_type, to_namespace, to_name)

    return {
        "success": True,
        "url": f"{cfg.app.base_url}/{repo_type}s/{to_id}",
        "message": f"Repository moved from {from_id} to {to_id}",
    }


@router.post("/repos/squash")
async def squash_repo(
    payload: SquashRepoPayload,
    auth: tuple[User | None, bool] = Depends(get_current_user_or_admin),
):
    """Squash repository to clear all commit history and compress storage.

    This operation:
    1. Moves repository to temporary name
    2. Moves back to original name
    3. Result: All commit history cleared, only current state preserved

    Accepts both user authentication and admin token (X-Admin-Token header).

    Args:
        payload: Squash parameters
        auth: Tuple of (user, is_admin) from authentication

    Returns:
        Success message

    Raises:
        HTTPException: If operation fails
    """
    user, is_admin = auth
    repo_id = payload.repo
    repo_type = payload.type

    # Parse repository ID
    parts = repo_id.split("/", 1)
    if len(parts) != 2:
        return hf_error_response(
            400, HFErrorCode.INVALID_REPO_ID, "Invalid repository ID"
        )

    namespace, name = parts

    # Check if repository exists
    repo_row = get_repository(repo_type, namespace, name)
    if not repo_row:
        return hf_repo_not_found(repo_id, repo_type)

    # Check if user has permission (admin bypasses)
    check_repo_delete_permission(repo_row, user, is_admin=is_admin)

    # Generate temporary repository name
    temp_suffix = uuid.uuid4().hex[:8]
    temp_name = f"{name}-squash-{temp_suffix}"
    temp_id = f"{namespace}/{temp_name}"

    logger.info(f"Squashing repository {repo_id} via temporary name {temp_id}")

    try:
        # Step 1: Move to temporary name
        logger.info(f"Step 1: Moving {repo_id} to temporary {temp_id}")

        # Use internal move logic
        from_lakefs_repo = lakefs_repo_name(repo_type, repo_id)

        # Migrate LakeFS FIRST (before updating DB)
        await _migrate_lakefs_repository(
            repo_type=repo_type, from_id=repo_id, to_id=temp_id
        )

        # Update DB AFTER successful migration
        with db.atomic():
            _update_repository_database_records(
                repo_row=repo_row,
                from_id=repo_id,
                to_id=temp_id,
                from_namespace=namespace,
                to_namespace=namespace,
                to_name=temp_name,
                moving_namespace=False,  # Same namespace
                repo_size=0,  # No quota change
            )

        # Clean up old storage
        await cleanup_repository_storage(
            repo_type=repo_type,
            namespace=namespace,
            name=name,
            lakefs_repo=from_lakefs_repo,
        )

        logger.success(f"Moved to temporary repository: {temp_id}")

        # Wait for old LakeFS repo to be fully deleted (with exponential backoff)
        # This ensures we can reuse the name immediately
        client = get_lakefs_client()
        old_deleted = False
        max_attempts = 20
        for attempt in range(max_attempts):
            if not await client.repository_exists(from_lakefs_repo):
                old_deleted = True
                logger.info(
                    f"Confirmed old repository {from_lakefs_repo} deleted after {attempt + 1} check(s)"
                )
                break
            # Exponential backoff: 0.05s, 0.1s, 0.2s, 0.4s, ...
            wait_time = 0.05 * (2 ** min(attempt, 5))
            logger.debug(
                f"Old repository still exists, waiting {wait_time:.2f}s... (attempt {attempt + 1}/{max_attempts})"
            )
            await asyncio.sleep(wait_time)

        if not old_deleted:
            logger.warning(
                f"Old repository {from_lakefs_repo} still exists after {max_attempts} checks"
            )
            # Continue anyway - the 409 error will be caught and handled

        # Step 2: Move back to original name
        logger.info(f"Step 2: Moving {temp_id} back to {repo_id}")

        # Reload repo row (it was updated to temp name)
        repo_row = get_repository(repo_type, namespace, temp_name)

        # Migrate LakeFS FIRST (before updating DB)
        await _migrate_lakefs_repository(
            repo_type=repo_type, from_id=temp_id, to_id=repo_id
        )

        # Update DB AFTER successful migration
        with db.atomic():
            _update_repository_database_records(
                repo_row=repo_row,
                from_id=temp_id,
                to_id=repo_id,
                from_namespace=namespace,
                to_namespace=namespace,
                to_name=name,
                moving_namespace=False,  # Same namespace
                repo_size=0,  # No quota change
            )

        # Clean up temp storage
        temp_lakefs_repo = lakefs_repo_name(repo_type, temp_id)
        await cleanup_repository_storage(
            repo_type=repo_type,
            namespace=namespace,
            name=temp_name,
            lakefs_repo=temp_lakefs_repo,
        )

        # Wait for temp LakeFS repo to be fully deleted
        temp_deleted = False
        for attempt in range(20):
            if not await client.repository_exists(temp_lakefs_repo):
                temp_deleted = True
                logger.info(
                    f"Confirmed temp repository {temp_lakefs_repo} deleted after {attempt + 1} check(s)"
                )
                break
            wait_time = 0.05 * (2 ** min(attempt, 5))
            await asyncio.sleep(wait_time)

        if not temp_deleted:
            logger.warning(
                f"Temp repository {temp_lakefs_repo} still exists after cleanup"
            )

        # Step 3: Recalculate repository storage after squashing
        # Storage might have changed after clearing history
        final_repo = get_repository(repo_type, namespace, name)
        if final_repo:
            logger.info(f"Recalculating storage for squashed repository {repo_id}")
            try:
                await update_repository_storage(final_repo)
                logger.info(
                    f"Storage recalculated for {repo_id}: {final_repo.used_bytes:,} bytes"
                )
            except Exception as e:
                logger.warning(f"Failed to recalculate storage for {repo_id}: {e}")

        logger.success(f"Repository squashed successfully: {repo_id}")

        return {
            "success": True,
            "message": f"Repository {repo_id} squashed successfully. All commit history has been cleared.",
        }

    except Exception as e:
        logger.exception(f"Repository squash failed for {repo_id}: {e}")

        # Try to recover by moving back from temp if it exists
        try:
            temp_repo = get_repository(repo_type, namespace, temp_name)
            if temp_repo:
                logger.info(f"Attempting to recover from temp repository: {temp_id}")
                # Move back from temp
                with db.atomic():
                    _update_repository_database_records(
                        repo_row=temp_repo,
                        from_id=temp_id,
                        to_id=repo_id,
                        from_namespace=namespace,
                        to_namespace=namespace,
                        to_name=name,
                        moving_namespace=False,
                        repo_size=0,
                    )
                logger.info("Recovery attempt completed")
        except Exception as recovery_error:
            logger.exception(f"Recovery failed: {recovery_error}")

        raise HTTPException(
            status_code=500,
            detail={
                "error": f"Failed to squash repository: {str(e)}",
            },
        )
