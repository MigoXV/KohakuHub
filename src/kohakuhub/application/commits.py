"""提交的唯一写入工作流：隔离 staging、条件发布、投影与可恢复清理。"""

import asyncio
import uuid
from dataclasses import dataclass

from kohakuhub.domain.commits import CommitRequest, InvalidCommit
from kohakuhub.infrastructure.write_guard import publication_guard


def actor_metadata(actor, extra=None):
    """User metadata cannot impersonate an author or an internal operation."""
    result = {
        key: value
        for key, value in (extra or {}).items()
        if key not in {"author", "hf-operation"}
    }
    return {**result, "author": actor.username}


@dataclass
class CommitConflict(Exception):
    message: str = "The branch was updated; retry with the current parent commit"


async def execute_commit(
    repo, actor, storage_repo, branch, request: CommitRequest, client
):
    operation_id = uuid.uuid4().hex
    # A recovery worker can try this lock without disrupting an active upload.
    async with publication_guard(repo.id, "operation:" + operation_id):
        async with publication_guard(-2, repo.namespace):
            return await _execute_commit(
                repo, actor, storage_repo, branch, request, client, operation_id
            )


async def _execute_commit(
    repo, actor, storage_repo, branch, request, client, operation_id
):
    from kohakuhub.config import cfg
    from kohakuhub.db import WriteOperation
    from kohakuhub.db_operations import should_use_lfs
    from kohakuhub.utils.s3 import get_object_metadata

    # Complete validation before staging, including storage prerequisites.
    for operation in request.operations:
        value = operation["value"]
        if operation["key"] == "file" and should_use_lfs(
            repo, value["path"], len(value["bytes"])
        ):
            raise InvalidCommit("This file must be uploaded using LFS")
        if operation["key"] == "lfsFile":
            oid = value["oid"]
            metadata = await get_object_metadata(
                cfg.s3.bucket, f"lfs/{oid[:2]}/{oid[2:4]}/{oid}"
            )
            if metadata["size"] != value["size"]:
                raise InvalidCommit("LFS object size does not match commit")
    if branch.startswith("hf-txn-"):
        raise InvalidCommit("Reserved branch name")
    base = (await client.get_branch(repository=storage_repo, branch=branch))[
        "commit_id"
    ]
    parent = request.header.get("parentCommit")
    if parent and not base.startswith(parent):
        raise CommitConflict()
    # Count growth against the namespace while its write lock is held. Existing
    # regular bytes at the same target path are replaced rather than counted twice.
    from kohakuhub.application.storage_accounting import check_quota
    from kohakuhub.infrastructure.versions import file_snapshot
    from kohakuhub.db import LFSObjectHistory
    import httpx

    growth = 0
    for op in request.operations:
        if op["key"] not in {"file", "lfsFile"}:
            continue
        value = op["value"]
        size = len(value["bytes"]) if op["key"] == "file" else value["size"]
        if (
            op["key"] == "lfsFile"
            and LFSObjectHistory.select()
            .where(
                (LFSObjectHistory.repository == repo)
                & (LFSObjectHistory.sha256 == value["oid"])
            )
            .exists()
        ):
            continue
        old_size = 0
        if op["key"] == "file":
            try:
                old = await file_snapshot(
                    repo, storage_repo, base, value["path"], client
                )
                old_size = 0 if old.lfs else old.size
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code != 404:
                    raise
        growth += max(0, size - old_size)
    allowed, error = check_quota(
        repo.namespace, growth, repo.private, repo.owner.is_org
    )
    if not allowed:
        raise InvalidCommit(error or "Storage quota exceeded")
    staging = "hf-txn-" + operation_id
    record = WriteOperation.create(
        operation_id=operation_id,
        repository=repo,
        branch=branch,
        base_commit=base,
        staging_branch=staging,
    )
    published = False
    created = False
    try:
        await client.create_branch(repository=storage_repo, name=staging, source=base)
        created = True
        for operation in request.operations:
            await apply_operation(client, storage_repo, staging, operation, base)
        if not request.operations:
            result = base
        else:
            prepared = await client.commit(
                repository=storage_repo,
                branch=staging,
                message=request.header["summary"],
                metadata={
                    "hf-operation": operation_id,
                    "author": actor.username,
                    "description": request.header.get("description", ""),
                },
            )
            record.result_commit = prepared["id"]
            record.state = "prepared"
            record.save()
            async with publication_guard(repo.id, branch):
                current = (
                    await client.get_branch(repository=storage_repo, branch=branch)
                )["commit_id"]
                if current != base:
                    raise CommitConflict()
                record.state = "publishing"
                record.save()
                # The destination is modified only by this atomic merge. All
                # source edits are invisible through destination reads.
                merge = await client.merge_into_branch(
                    repository=storage_repo,
                    source_ref=staging,
                    destination_branch=branch,
                    message=request.header["summary"],
                    metadata={
                        "hf-operation": operation_id,
                        "author": actor.username,
                        "description": request.header.get("description", ""),
                    },
                    squash_merge=True,
                )
                result = merge["reference"]
                published = True
        record.result_commit = result
        record.state = "published"
        record.save()
        try:
            await project_commit(
                repo, actor, storage_repo, branch, result, request, client
            )
        except Exception as exc:
            # Projections are rebuildable. A successfully published commit is
            # never falsely reported as a failed write because of indexing.
            record.state = "projection_pending"
            record.error = type(exc).__name__
            record.save()
        return result
    except BaseException as exc:
        if record.state == "publishing":
            # A timed-out merge may have succeeded remotely. Leave a durable
            # reconciliation record rather than publishing a second time.
            record.state = "publication_unknown"
        else:
            record.state = "failed"
        record.error = type(exc).__name__
        record.save()
        raise
    finally:
        if created and record.state != "publication_unknown":
            try:
                await asyncio.shield(
                    client.delete_branch(
                        repository=storage_repo, branch=staging, force=True
                    )
                )
                if record.state == "published":
                    record.state = "completed"
                record.save()
            except Exception:
                record.state = "cleanup_pending" if published else "aborted_cleanup"
                record.save()


async def apply_operation(client, repository, staging, operation, base):
    from kohakuhub.config import cfg

    value, key = operation["value"], operation["key"]
    path = value["path"]
    if key == "file":
        await client.upload_object(
            repository=repository, branch=staging, path=path, content=value["bytes"]
        )
    elif key == "lfsFile":
        oid = value["oid"]
        await client.link_physical_address(
            repository=repository,
            branch=staging,
            path=path,
            staging_metadata={
                "staging": {
                    "physical_address": f"s3://{cfg.s3.bucket}/lfs/{oid[:2]}/{oid[2:4]}/{oid}"
                },
                "checksum": "sha256:" + oid,
                "size_bytes": value["size"],
            },
        )
    elif key == "copyFile":
        from kohakuhub.utils.lakefs import resolve_revision

        source, _ = await resolve_revision(
            client, repository, value.get("srcRevision") or base
        )
        obj = await client.stat_object(
            repository=repository, ref=source, path=value["srcPath"]
        )
        if str(obj.get("checksum", "")).startswith("sha256:") or "/lfs/" in obj.get(
            "physical_address", ""
        ):
            await client.link_physical_address(
                repository=repository,
                branch=staging,
                path=path,
                staging_metadata={
                    "staging": {"physical_address": obj["physical_address"]},
                    "checksum": obj["checksum"],
                    "size_bytes": obj["size_bytes"],
                },
            )
        else:
            # LakeFS-owned addresses are not reusable staging signatures.
            # Regular files go through its object API; shared LFS objects keep
            # their verified global content address.
            content = await client.get_object(
                repository=repository, ref=source, path=value["srcPath"]
            )
            await client.upload_object(
                repository=repository, branch=staging, path=path, content=content
            )
    elif key == "deletedFile":
        await client.delete_object(repository=repository, branch=staging, path=path)
    elif key == "deletedFolder":
        after, paths = None, []
        while True:
            page = await client.list_objects(
                repository=repository,
                ref=staging,
                prefix=path + "/",
                after=after,
                amount=1000,
            )
            paths.extend(
                v["path"]
                for v in page.get("results", [])
                if v.get("path_type") == "object"
            )
            pagination = page.get("pagination", {})
            if not pagination.get("has_more"):
                break
            after = pagination["next_offset"]
        for target in paths:
            await client.delete_object(
                repository=repository, branch=staging, path=target
            )


async def project_commit(repo, actor, storage_repo, branch, commit, request, client):
    from kohakuhub.db import Commit
    from kohakuhub.db_operations import create_commit

    if (
        not Commit.select()
        .where((Commit.repository == repo) & (Commit.commit_id == commit))
        .exists()
    ):
        create_commit(
            commit_id=commit,
            repository=repo,
            repo_type=repo.repo_type,
            branch=branch,
            author=actor,
            username=actor.username,
            message=request.header["summary"],
            description=request.header.get("description", ""),
        )
    async with publication_guard(repo.id, branch):
        await project_version(repo, storage_repo, branch, commit, client)


async def project_version(repo, storage_repo, branch, commit, client):
    """Rebuild metadata from immutable content. Caller holds publication_guard.

    LFS retention follows every published version; only the current main head
    owns the mutable File projection. No failed or side-branch upload can own it.
    """
    from kohakuhub.db import File, db
    from kohakuhub.infrastructure.versions import file_snapshot
    from kohakuhub.application.lfs_gc import track_lfs_object
    from kohakuhub.application.storage_accounting import (
        update_repository_storage,
        update_namespace_storage,
    )
    from kohakuhub.db_operations import get_organization
    from kohakuhub.db import Commit, User
    from kohakuhub.db_operations import create_commit
    from kohakuhub.application.discovery import queue_discovery

    if (
        not Commit.select()
        .where((Commit.repository == repo) & (Commit.commit_id == commit))
        .exists()
    ):
        info = await client.get_commit(repository=storage_repo, commit_id=commit)
        username = info.get("metadata", {}).get("author")
        actor = User.get_or_none(User.username == username) if username else None
        if actor is None:
            raise ValueError("Commit author is unavailable for index recovery")
        create_commit(
            commit,
            repo,
            repo.repo_type,
            branch,
            actor,
            username,
            info.get("message", ""),
            info.get("metadata", {}).get("description", ""),
        )
    if branch == "main" and repo.repo_type in {"model", "dataset"}:
        main = await client.get_branch(repository=storage_repo, branch="main")
        queue_discovery(repo, main["commit_id"])
    snapshots, after = [], None
    while True:
        page = await client.list_objects(
            repository=storage_repo, ref=commit, amount=1000, after=after
        )
        for obj in page.get("results", []):
            if obj.get("path_type") != "object":
                continue
            row = await file_snapshot(
                repo, storage_repo, commit, obj["path"], client, obj=obj
            )
            snapshots.append(row)
            if row.lfs:
                track_lfs_object(
                    repo.repo_type,
                    repo.namespace,
                    repo.name,
                    row.path,
                    row.etag,
                    row.size,
                    commit,
                )
        if not page.get("pagination", {}).get("has_more"):
            break
        after = page["pagination"]["next_offset"]
    if branch == "main":
        current = (await client.get_branch(repository=storage_repo, branch="main"))[
            "commit_id"
        ]
        if current != commit:
            # Rebuild the newer head instead of resurrecting stale path rows.
            await project_version(repo, storage_repo, branch, current, client)
            return
        with db.atomic():
            File.update(is_deleted=True).where(File.repository == repo).execute()
            for row in snapshots:
                File.insert(
                    repository=repo,
                    path_in_repo=row.path,
                    size=row.size,
                    sha256=row.etag,
                    lfs=row.lfs,
                    owner=repo.owner,
                    is_deleted=False,
                ).on_conflict(
                    conflict_target=(File.repository, File.path_in_repo),
                    update={
                        File.size: row.size,
                        File.sha256: row.etag,
                        File.lfs: row.lfs,
                        File.is_deleted: False,
                    },
                ).execute()
    await update_repository_storage(repo)
    await update_namespace_storage(
        repo.namespace, get_organization(repo.namespace) is not None
    )


async def recover_operations():
    """Reconcile publication, rebuild projections, then clean temporary branches.

    A journal is completed only after all work succeeded. An uncertain remote
    result remains uncertain when history cannot prove publication or rejection.
    """
    from kohakuhub.db import WriteOperation
    from kohakuhub.utils.lakefs import get_lakefs_client, lakefs_repo_name

    client = get_lakefs_client()
    for record in WriteOperation.select().where(
        WriteOperation.state.not_in(["completed", "failed"])
    ):
        repo = record.repository
        storage_repo = lakefs_repo_name(repo.repo_type, repo.full_id)
        try:
            async with publication_guard(
                repo.id, "operation:" + record.operation_id, timeout_seconds=0
            ):
                async with publication_guard(repo.id, record.branch):
                    if record.state == "aborted_cleanup":
                        record.state = "failed"
                    known = record.state in {
                        "published",
                        "projection_pending",
                        "cleanup_pending",
                        "failed",
                    }
                    if not known:
                        # Search committed history, including when newer writes have
                        # advanced the branch since a timed-out publish.
                        after, found = None, None
                        while True:
                            page = await client.log_commits(
                                repository=storage_repo,
                                ref=record.branch,
                                amount=1000,
                                after=after,
                            )
                            found = next(
                                (
                                    c["id"]
                                    for c in page.get("results", [])
                                    if c.get("metadata", {}).get("hf-operation")
                                    == record.operation_id
                                ),
                                None,
                            )
                            if found or not page.get("pagination", {}).get("has_more"):
                                break
                            after = page["pagination"]["next_offset"]
                        if found:
                            record.result_commit = found
                            record.state = "published"
                            record.save()
                        elif (
                            record.state == "publication_unknown"
                            or record.state == "publishing"
                        ):
                            # Never infer failure solely from an absent current head
                            # (a concurrent reset may have removed published history).
                            record.state = "publication_unknown"
                            record.save()
                            continue
                        else:
                            record.state = "failed"
                    if record.state != "failed":
                        await project_version(
                            repo,
                            storage_repo,
                            record.branch,
                            record.result_commit,
                            client,
                        )
                    try:
                        await client.delete_branch(
                            repository=storage_repo,
                            branch=record.staging_branch,
                            force=True,
                        )
                    except Exception as exc:
                        import httpx

                        if (
                            not isinstance(exc, httpx.HTTPStatusError)
                            or exc.response.status_code != 404
                        ):
                            raise
                    if record.state != "failed":
                        record.state = "completed"
                    record.error = None
                    record.save()
        except TimeoutError:
            continue
        except Exception as exc:
            record.error = type(exc).__name__
            record.save()
