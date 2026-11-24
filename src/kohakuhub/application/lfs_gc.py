"""Garbage collection utilities for LFS objects."""

import asyncio
from datetime import datetime, timezone
from typing import List, Optional

from kohakuhub.config import cfg
from kohakuhub.db import File, LFSObjectHistory, Repository
from kohakuhub.db_operations import (
    create_lfs_history,
    get_effective_lfs_keep_versions,
    get_repository,
    should_use_lfs,
)
from kohakuhub.logger import get_logger
from kohakuhub.utils.lakefs import get_lakefs_client
from kohakuhub.utils.s3 import delete_objects_with_prefix, get_s3_client, object_exists

logger = get_logger("GC")


def track_lfs_object(
    repo_type: str,
    namespace: str,
    name: str,
    path_in_repo: str,
    sha256: str,
    size: int,
    commit_id: str,
):
    """Track LFS object usage in a commit.

    Always creates a new LFSObjectHistory entry for full commit tracking.
    GC will count unique oids to determine what to delete.

    Args:
        repo_type: Repository type (model/dataset/space)
        namespace: Repository namespace
        name: Repository name
        path_in_repo: File path in repository
        sha256: LFS object SHA256 hash
        size: Object size in bytes
        commit_id: LakeFS commit ID
    """
    logger.info(
        f"[TRACK_LFS_OBJECT_CALLED] repo={repo_type}/{namespace}/{name}, "
        f"path={path_in_repo}, sha256={sha256[:8]}, size={size:,}, commit={commit_id[:8]}"
    )

    # Get repository FK object
    repo = get_repository(repo_type, namespace, name)
    if not repo:
        logger.error(f"Repository not found: {repo_type}/{namespace}/{name}")
        return

    # Try to find corresponding File record for FK link
    file_fk = File.get_or_none(
        (File.repository == repo) & (File.path_in_repo == path_in_repo)
    )

    # Always create new LFS history entry with FK objects
    create_lfs_history(
        repository=repo,
        path_in_repo=path_in_repo,
        sha256=sha256,
        size=size,
        commit_id=commit_id,
        file=file_fk,  # Optional FK for faster lookups
    )
    logger.success(
        f"[TRACK_LFS_OBJECT_DONE] Created LFS history for {path_in_repo} "
        f"(sha256={sha256[:8]}, commit={commit_id[:8]})"
    )


def get_old_lfs_versions(
    repo: Repository,
    path_in_repo: str,
    keep_count: int,
) -> List[str]:
    """Get old LFS object hashes that should be garbage collected.

    Counts UNIQUE oids (sha256), not individual history entries.
    If the same oid appears in multiple commits, it's counted once.
    Keeps the newest K unique oids, deletes all others.

    Args:
        repo: Repository FK object
        path_in_repo: File path
        keep_count: Number of unique versions to keep

    Returns:
        List of SHA256 hashes to delete
    """
    # Get all historical versions for this file using repository FK, sorted by creation date (newest first)
    history = (
        LFSObjectHistory.select()
        .where(
            (LFSObjectHistory.repository == repo)
            & (LFSObjectHistory.path_in_repo == path_in_repo)
        )
        .order_by(LFSObjectHistory.created_at.desc())
    )

    all_versions = list(history)

    if not all_versions:
        logger.debug(f"No LFS history for {path_in_repo}")
        return []

    # Extract unique sha256 values in order (newest first)
    unique_oids = []
    seen_oids = set()

    for version in all_versions:
        if version.sha256 not in seen_oids:
            unique_oids.append(version.sha256)
            seen_oids.add(version.sha256)

    # Check if we have enough unique versions to trigger GC
    if len(unique_oids) <= keep_count:
        logger.debug(
            f"Only {len(unique_oids)} unique version(s) of {path_in_repo} "
            f"({len(all_versions)} total entries), keeping all"
        )
        return []

    # Keep the newest K unique oids, delete the rest
    keep_oids = set(unique_oids[:keep_count])
    delete_oids = unique_oids[keep_count:]

    logger.info(
        f"GC for {path_in_repo}: {len(unique_oids)} unique version(s), "
        f"keeping {len(keep_oids)}, marking {len(delete_oids)} for deletion"
    )

    return delete_oids


def cleanup_lfs_object(sha256: str, repo: Optional[Repository] = None) -> bool:
    """Delete an LFS object from S3 if it's not used anywhere.

    Args:
        sha256: LFS object hash
        repo: Optional Repository FK - restrict check to specific repo

    Returns:
        True if deleted, False if still in use or deletion failed
    """
    # Check if this object is still referenced in current files (active files only)
    query = File.select().where(
        (File.sha256 == sha256) & (File.lfs == True) & (File.is_deleted == False)
    )
    if repo:
        query = query.where(File.repository == repo)

    current_uses = query.count()

    if current_uses > 0:
        logger.debug(
            f"LFS object {sha256[:8]} still used by {current_uses} active file(s), keeping"
        )
        return False

    # Check if this object is referenced in any commit history (other repos might use it)
    if not repo:
        # Global check across all repos
        history_uses = (
            LFSObjectHistory.select().where(LFSObjectHistory.sha256 == sha256).count()
        )

        if history_uses > 0:
            logger.debug(
                f"LFS object {sha256[:8]} in history ({history_uses} references), keeping"
            )
            return False

    # Safe to delete from S3
    try:
        lfs_key = f"lfs/{sha256[:2]}/{sha256[2:4]}/{sha256}"
        s3_client = get_s3_client()
        s3_client.delete_object(Bucket=cfg.s3.bucket, Key=lfs_key)

        logger.success(f"Deleted LFS object from S3: {lfs_key}")

        # Remove from history table using repository FK
        if repo:
            deleted_count = (
                LFSObjectHistory.delete()
                .where(
                    (LFSObjectHistory.repository == repo)
                    & (LFSObjectHistory.sha256 == sha256)
                )
                .execute()
            )
            logger.warning(
                f"[LFS_HISTORY_DELETE] Removed {deleted_count} history record(s) "
                f"for sha256={sha256[:8]} in repo={repo.full_id}"
            )
        else:
            deleted_count = (
                LFSObjectHistory.delete()
                .where(LFSObjectHistory.sha256 == sha256)
                .execute()
            )
            logger.warning(
                f"[LFS_HISTORY_DELETE] Removed {deleted_count} history record(s) "
                f"for sha256={sha256[:8]} (global cleanup)"
            )

        return True

    except Exception as e:
        logger.exception(f"Failed to delete LFS object {sha256[:8]}", e)
        return False


def run_gc_for_file(
    repo_type: str,
    namespace: str,
    name: str,
    path_in_repo: str,
    current_commit_id: str,
) -> int:
    """Run garbage collection for a specific file.

    Args:
        repo_type: Repository type (model/dataset/space)
        namespace: Repository namespace
        name: Repository name
        path_in_repo: File path
        current_commit_id: Current commit ID

    Returns:
        Number of objects deleted
    """
    if not cfg.app.lfs_auto_gc:
        logger.debug("Auto GC disabled, skipping")
        return 0

    # Get repository FK object
    repo = get_repository(repo_type, namespace, name)
    if not repo:
        logger.error(f"Repository not found: {repo_type}/{namespace}/{name}")
        return 0

    # Use repo-specific keep_versions setting
    keep_count = get_effective_lfs_keep_versions(repo)
    old_hashes = get_old_lfs_versions(repo, path_in_repo, keep_count)

    if not old_hashes:
        return 0

    deleted_count = 0
    for sha256 in old_hashes:
        if cleanup_lfs_object(sha256, repo):
            deleted_count += 1

    if deleted_count > 0:
        logger.success(
            f"GC completed for {path_in_repo}: deleted {deleted_count} old version(s)"
        )

    return deleted_count


async def check_lfs_recoverability(
    repo: Repository, commit_id: str
) -> tuple[bool, list[str]]:
    """Check if all LFS files in a commit are still available in S3.

    Args:
        repo: Repository FK object
        commit_id: Commit ID to check

    Returns:
        Tuple of (all_recoverable: bool, missing_files: list[str])
    """
    # Get all LFS objects from this commit using repository FK and backref
    lfs_objects = list(
        repo.lfs_history.select().where(LFSObjectHistory.commit_id == commit_id)
    )

    if not lfs_objects:
        # No LFS files in this commit, always recoverable
        return True, []

    missing_files = []

    # Check S3 existence concurrently
    async def check_lfs_object(lfs_obj):
        lfs_key = f"lfs/{lfs_obj.sha256[:2]}/{lfs_obj.sha256[2:4]}/{lfs_obj.sha256}"
        exists = await object_exists(cfg.s3.bucket, lfs_key)

        if not exists:
            logger.warning(
                f"LFS object missing for {lfs_obj.path_in_repo}: {lfs_obj.sha256[:8]}"
            )
            return lfs_obj.path_in_repo
        return None

    results = await asyncio.gather(
        *[check_lfs_object(lfs_obj) for lfs_obj in lfs_objects]
    )
    missing_files = [path for path in results if path is not None]

    all_recoverable = len(missing_files) == 0

    if all_recoverable:
        logger.info(
            f"All {len(lfs_objects)} LFS files in commit {commit_id[:8]} are recoverable"
        )
    else:
        logger.warning(
            f"{len(missing_files)} LFS files in commit {commit_id[:8]} are NOT recoverable"
        )

    return all_recoverable, missing_files


async def check_commit_range_recoverability(
    lakefs_repo: str,
    repo_type: str,
    namespace: str,
    name: str,
    target_commit: str,
    current_branch: str,
) -> tuple[bool, list[str], list[str]]:
    """Check if all LFS files in commit range (target to HEAD) are recoverable.

    For reset operations, we need to ensure all commits from target to current HEAD
    have their LFS files available, because the operation traverses this range.

    Args:
        lakefs_repo: LakeFS repository name
        repo_type: Repository type (model/dataset/space)
        namespace: Repository namespace
        name: Repository name
        target_commit: Target commit to reset to
        current_branch: Current branch name

    Returns:
        Tuple of (all_recoverable: bool, missing_files: list[str], affected_commits: list[str])
    """
    client = get_lakefs_client()

    # Get repository FK object
    repo = get_repository(repo_type, namespace, name)
    if not repo:
        logger.error(f"Repository not found: {repo_type}/{namespace}/{name}")
        return False, [], []

    # Get all commits from target to HEAD
    try:
        # Paginate through commits to find target
        commit_list = []
        after = ""
        has_more = True
        target_index = None

        while has_more and target_index is None:
            commits_result = await client.log_commits(
                repository=lakefs_repo,
                ref=current_branch,
                amount=1000,  # LakeFS maximum
                after=after,
            )

            results = commits_result.get("results", [])
            current_batch_start = len(commit_list)
            commit_list.extend(results)

            # Find target commit in current batch
            for i, commit in enumerate(results):
                if commit["id"] == target_commit:
                    target_index = current_batch_start + i
                    break

            # Check pagination
            pagination = commits_result.get("pagination", {})
            has_more = pagination.get("has_more", False)
            if has_more:
                after = pagination.get("next_offset", "")

        if target_index is None:
            logger.warning(
                f"Target commit {target_commit[:8]} not found in branch history (checked {len(commit_list)} commits)"
            )
            return False, [], []

        # Check all commits from index 0 (HEAD) to target_index (inclusive)
        commits_to_check = commit_list[: target_index + 1]

        logger.info(
            f"Checking LFS recoverability for {len(commits_to_check)} commit(s) "
            f"from HEAD to {target_commit[:8]}"
        )

        all_missing_files = []
        affected_commits = []

        # Check all commits concurrently
        async def check_commit(commit):
            commit_id = commit["id"]
            recoverable, missing = await check_lfs_recoverability(repo, commit_id)
            return recoverable, missing, commit_id

        results = await asyncio.gather(
            *[check_commit(commit) for commit in commits_to_check]
        )

        for recoverable, missing, commit_id in results:
            if not recoverable:
                all_missing_files.extend(missing)
                affected_commits.append(commit_id)

        all_recoverable = len(all_missing_files) == 0

        if all_recoverable:
            logger.success(
                f"All LFS files in {len(commits_to_check)} commit(s) are recoverable"
            )
        else:
            logger.warning(
                f"Found {len(all_missing_files)} missing LFS file(s) across "
                f"{len(affected_commits)} commit(s)"
            )

        return all_recoverable, all_missing_files, affected_commits

    except Exception as e:
        logger.exception(f"Failed to check commit range recoverability", e)
        return False, [], []


async def cleanup_repository_storage(
    repo_type: str,
    namespace: str,
    name: str,
    lakefs_repo: str,
) -> dict[str, int]:
    """Clean up S3 storage for a deleted or moved repository.

    This function:
    1. Deletes the repository folder in S3 (LakeFS data)
    2. Cleans up LFS objects that are only used by this repository

    LFS objects are only deleted if they are not referenced by any other repository.

    Args:
        repo_type: Repository type (model/dataset/space)
        namespace: Repository namespace
        name: Repository name
        lakefs_repo: LakeFS repository name (for S3 prefix)

    Returns:
        Dict with 'repo_objects_deleted' and 'lfs_objects_deleted' counts
    """
    # Get repository FK object
    repo = get_repository(repo_type, namespace, name)
    if not repo:
        logger.error(f"Repository not found: {repo_type}/{namespace}/{name}")
        return {
            "repo_objects_deleted": 0,
            "lfs_objects_deleted": 0,
            "lfs_history_deleted": 0,
        }

    # 1. Delete repository folder in S3 (LakeFS data)
    repo_prefix = f"{lakefs_repo}/"
    repo_objects_deleted = await delete_objects_with_prefix(cfg.s3.bucket, repo_prefix)

    logger.info(
        f"Deleted {repo_objects_deleted} repository object(s) from S3 prefix: {repo_prefix}"
    )

    # 2. Clean up LFS objects that were only used by this repository
    # Get all LFS objects ever used by this repository using backref
    lfs_objects = list(repo.lfs_history.select(LFSObjectHistory.sha256).distinct())

    lfs_objects_deleted = 0
    for lfs_obj in lfs_objects:
        sha256 = lfs_obj.sha256

        # Check if this LFS object is used by any other repository or file
        # cleanup_lfs_object will check:
        # - Current File table (any repo)
        # - LFSObjectHistory (any other repo)
        # Only deletes if not referenced anywhere
        if cleanup_lfs_object(sha256, repo=None):
            lfs_objects_deleted += 1

    if lfs_objects_deleted > 0:
        logger.success(
            f"Cleaned up {lfs_objects_deleted} unreferenced LFS object(s) for {repo_type}/{namespace}/{name}"
        )

    # 3. Clean up LFSObjectHistory for this repository using repository FK
    history_deleted = (
        LFSObjectHistory.delete().where(LFSObjectHistory.repository == repo).execute()
    )

    logger.info(
        f"Removed {history_deleted} LFS history record(s) for repository: {repo_type}/{namespace}/{name}"
    )

    return {
        "repo_objects_deleted": repo_objects_deleted,
        "lfs_objects_deleted": lfs_objects_deleted,
        "lfs_history_deleted": history_deleted,
    }
