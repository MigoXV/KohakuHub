"""不可变版本的元数据适配器；当前 File 投影不参与历史查询。"""

from dataclasses import dataclass
from kohakuhub.db import CommitIdentity, File, FileSnapshot, LFSObjectHistory
from kohakuhub.domain.commits import git_blob_id


def public_commit(repo, storage_id):
    value = storage_id[:40]
    row, _ = CommitIdentity.get_or_create(
        repository=repo, storage_id=storage_id, defaults={"public_id": value}
    )
    if row.public_id != value:
        return row.public_id
    return value


def published_lfs_size(repo, oid, size=None):
    current = File.select(File.size).where(
        File.repository == repo, File.sha256 == oid, File.lfs, File.is_deleted == False
    )
    history = LFSObjectHistory.select(LFSObjectHistory.size).where(
        LFSObjectHistory.repository == repo, LFSObjectHistory.sha256 == oid
    )
    if size is not None:
        current = current.where(File.size == size)
        history = history.where(LFSObjectHistory.size == size)
    found = current.limit(1).scalar()
    return history.limit(1).scalar() if found is None else found


async def file_snapshot(repo, storage_repo, revision, path, client, obj=None):
    from kohakuhub.utils.lakefs import resolve_revision

    commit_id, _ = await resolve_revision(client, storage_repo, revision)
    return await snapshot_at_commit(repo, storage_repo, commit_id, path, client, obj)


async def snapshot_at_commit(repo, storage_repo, commit_id, path, client, obj=None):
    row = FileSnapshot.get_or_none(
        (FileSnapshot.repository == repo)
        & (FileSnapshot.commit_id == commit_id)
        & (FileSnapshot.path == path)
    )
    if row is not None:
        return row
    obj = obj or await client.stat_object(
        repository=storage_repo, ref=commit_id, path=path
    )
    checksum = str(obj.get("checksum", ""))
    physical = obj.get("physical_address", "")
    lfs = checksum.startswith("sha256:") or "/lfs/" in physical
    if lfs:
        etag = (
            checksum.removeprefix("sha256:")
            if checksum.startswith("sha256:")
            else physical.rsplit("/", 1)[-1]
        )
        if len(etag) != 64:
            raise ValueError("Storage returned invalid LFS digest")
        pointer = f"version https://git-lfs.github.com/spec/v1\noid sha256:{etag}\nsize {obj['size_bytes']}\n".encode()
        blob = git_blob_id(pointer)
    else:
        content = await client.get_object(
            repository=storage_repo, ref=commit_id, path=path
        )
        etag = blob = git_blob_id(content)
    row, _ = FileSnapshot.get_or_create(
        repository=repo,
        commit_id=commit_id,
        path=path,
        defaults={"size": obj["size_bytes"], "etag": etag, "blob_id": blob, "lfs": lfs},
    )
    return row
