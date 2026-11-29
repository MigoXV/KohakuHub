"""仓库物理清理的持久账本；生命周期独立于已删除的仓库行。"""

import asyncio
import json
import uuid

from kohakuhub.config import cfg
from kohakuhub.db import CleanupTask, DatasetCopyLfs, File, LFSObjectHistory, Repository
from kohakuhub.utils.lakefs import get_lakefs_client
from kohakuhub.utils.s3 import delete_objects_with_prefix


async def wait_storage_deleted(client, storage_repo):
    for _ in range(30):
        if not await client.repository_exists(storage_repo):
            return True
        await asyncio.sleep(0.1)
    return False


def prepare_cleanup(repo, storage_repo, actor=None):
    oids = {
        r.sha256
        for r in LFSObjectHistory.select().where(LFSObjectHistory.repository == repo)
    }
    oids.update(
        r.sha256 for r in File.select().where((File.repository == repo) & File.lfs)
    )
    return CleanupTask.create(
        task_id=uuid.uuid4().hex,
        repo_type=repo.repo_type,
        full_id=repo.full_id,
        storage_repo=storage_repo,
        bucket=cfg.s3.bucket,
        lfs_oids=json.dumps(sorted(oids)),
        requested_by_id=actor.id if actor else None,
        xet_scope=repo.xet_scope,
    )


async def _run_cleanup(task):
    """Idempotent; never delete a live repository namespace or a shared LFS object."""
    task.attempts += 1
    try:
        if Repository.get_or_none(
            (Repository.repo_type == task.repo_type)
            & (Repository.full_id == task.full_id)
        ):
            task.state = "blocked"
            task.error = "Repository still exists"
            return
        if not await wait_storage_deleted(get_lakefs_client(), task.storage_repo):
            task.state = "pending"
            task.error = "Storage repository deletion is still pending"
            return
        await delete_objects_with_prefix(task.bucket, task.storage_repo + "/")
        if task.xet_scope:
            from kohakuhub.infrastructure.xet import drop_copy_references

            await drop_copy_references(task.xet_scope)
        for oid in json.loads(task.lfs_oids):
            if len(oid) != 64 or any(c not in "0123456789abcdef" for c in oid):
                raise ValueError("Invalid cleanup digest")
            if (
                File.select().where(File.sha256 == oid).exists()
                or LFSObjectHistory.select()
                .where(LFSObjectHistory.sha256 == oid)
                .exists()
                or DatasetCopyLfs.select().where(DatasetCopyLfs.sha256 == oid).exists()
            ):
                continue
            await delete_objects_with_prefix(
                task.bucket, f"lfs/{oid[:2]}/{oid[2:4]}/{oid}"
            )
        task.state, task.error = "completed", None
    except Exception as exc:
        task.state, task.error = "pending", type(exc).__name__
    finally:
        task.save()


async def run_cleanup(task):
    from kohakuhub.infrastructure.write_guard import publication_guard

    async with publication_guard(-1, task.storage_repo):
        await _run_cleanup(task)


async def retry_cleanup():
    for task in CleanupTask.select().where(
        CleanupTask.state.in_(["prepared", "pending", "blocked"])
    ):
        await run_cleanup(task)
