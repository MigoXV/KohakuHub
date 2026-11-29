"""Scoped access to Shardline's Xet content-addressed storage."""

import asyncio
import hashlib
import hmac
import json
import re
import tempfile
import time
from contextlib import closing, nullcontext
from datetime import timezone
from functools import lru_cache
from urllib.parse import urlencode

import httpx
from peewee import chunked

from kohakuhub.config import cfg

TOKEN_SECONDS = 900
XET_ONLY_METADATA = "kohakuhub-xet-only"
VERIFIED_RANGE_MAX_BYTES = 1024 * 1024
PREVIEW_RANGE_CONCURRENCY = 4


class StorageUnavailable(RuntimeError):
    pass


def valid_hash(value: str) -> bool:
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None


def token_for(resource, subject, *, write=False):
    expires = int(time.time()) + TOKEN_SECONDS
    claims = {
        "issuer": "kohakuhub",
        "subject": str(subject),
        "scope": "Write" if write else "Read",
        "repository": {
            "provider": "generic",
            "owner": "kohakuhub",
            "name": resource,
            "revision": None,
        },
        "expires_at_unix_seconds": expires,
    }
    payload = json.dumps(claims, separators=(",", ":")).encode()
    signature = hmac.digest(cfg.xet.signing_key.encode(), payload, "sha256")
    return f"{payload.hex()}.{signature.hex()}", expires


def get_token_headers(resource, user, *, write=False):
    if not cfg.xet.enabled:
        raise StorageUnavailable("Xet storage is disabled")
    token, expires = token_for(
        resource, user.id if user is not None else "anonymous", write=write
    )
    return {
        "X-Xet-Cas-Url": (cfg.xet.public_endpoint or cfg.xet.endpoint).rstrip("/"),
        "X-Xet-Access-Token": token,
        "X-Xet-Token-Expiration": str(expires),
        "Cache-Control": "private, no-store",
    }


def repo_scope(repo):
    if scope := getattr(repo, "xet_scope", None):
        return scope
    created = repo.created_at
    created = (
        created.replace(tzinfo=timezone.utc)
        if created.tzinfo is None
        else created.astimezone(timezone.utc)
    )
    return (
        "repo-"
        + hashlib.sha256(f"{repo.id}:{created.isoformat()}".encode()).hexdigest()[:32]
    )


def supports_repo(repo):
    return cfg.xet.enabled and repo.repo_type in {"model", "dataset"}


def native_blob(repo, sha256, size=None):
    from kohakuhub.db import RepositoryXetBlob

    row = RepositoryXetBlob.get_or_none(
        RepositoryXetBlob.repository == repo, RepositoryXetBlob.sha256 == sha256
    )
    return row if row and (size is None or row.size == size) else None


def file_hashes(repo, digests):
    """Find the Xet storage identifiers for a batch of file snapshots."""
    if not supports_repo(repo):
        return {}

    from kohakuhub.db import RepositoryXetBlob

    hashes = {}
    for batch in chunked(set(digests), 500):
        rows = (
            RepositoryXetBlob.select(
                RepositoryXetBlob.sha256,
                RepositoryXetBlob.size,
                RepositoryXetBlob.xet_hash,
            )
            .where(
                RepositoryXetBlob.repository == repo,
                RepositoryXetBlob.sha256.in_(batch),
            )
            .tuples()
        )
        hashes.update({(sha256, size): xet_hash for sha256, size, xet_hash in rows})
    return hashes


def is_native_reference(obj):
    return (obj.get("metadata") or {}).get(XET_ONLY_METADATA) == "1"


def native_reference(repo, obj):
    checksum = (obj.get("checksum") or "").removeprefix("sha256:")
    blob = (
        native_blob(repo, checksum, obj["size_bytes"]) if supports_repo(repo) else None
    )
    if blob is None:
        raise StorageUnavailable("The Xet reference is unavailable")
    return blob


def read_range(stream, start, length):
    data = b"".join(stream(start, start + length))
    if len(data) != length:
        raise OSError("Incomplete Xet range read")
    return data


def compatibility_signature(repo, sha256, filename, expires):
    claims = json.dumps(
        ["kohakuhub-lfs-download", repo_scope(repo), sha256, filename, expires],
        separators=(",", ":"),
    ).encode()
    return hmac.digest(cfg.xet.signing_key.encode(), claims, "sha256").hex()


def compatibility_url(repo, sha256, filename="", *, same_origin=False):
    expires = int(time.time()) + 3600
    query = urlencode(
        {
            "expires": expires,
            "filename": filename,
            "signature": compatibility_signature(repo, sha256, filename, expires),
        }
    )
    path = f"{cfg.app.api_base}/xet-download/{repo.id}/{sha256}?{query}"
    return path if same_origin else f"{cfg.app.base_url.rstrip('/')}{path}"


def parse_byte_range(value, size):
    """Return a half-open interval for a satisfiable single HTTP byte range."""
    match = re.fullmatch(r"bytes=([0-9]{0,20})-([0-9]{0,20})", value)
    if match and size:
        first, last = match.groups()
        if first:
            start = int(first)
            end = min(int(last) + 1, size) if last else size
        elif last:
            start, end = max(0, size - int(last)), size
        else:
            return None
        if start < end:
            return start, end
    return None


def bucket_scope(bucket):
    return f"bucket-{bucket.storage_id}"


def internal_headers(resource):
    token, _ = token_for(resource, "kohakuhub")
    return {"Authorization": f"Bearer {token}"}


async def copy_references(source, target, blobs):
    source_headers = internal_headers(source)
    target_token, _ = token_for(target, "kohakuhub", write=True)
    headers = {
        "Authorization": f"Bearer {target_token}",
        "X-Source-Authorization": source_headers["Authorization"],
    }
    try:
        for batch in chunked(blobs, 32):
            response = await client().post(
                "/v1/hub/xet-copy-references", headers=headers, json=list(batch), timeout=60
            )
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise StorageUnavailable("Xet storage could not copy the references") from exc


async def drop_copy_references(scope):
    token, _ = token_for(scope, "kohakuhub", write=True)
    try:
        response = await client().delete(
            "/v1/hub/xet-copy-references", headers={"Authorization": f"Bearer {token}"}
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise StorageUnavailable("Xet storage could not release the references") from exc


@lru_cache(maxsize=1)
def client():
    return httpx.AsyncClient(base_url=cfg.xet.endpoint.rstrip("/"), timeout=15)


async def close_client():
    if client.cache_info().currsize:
        await client().aclose()
        client.cache_clear()
    native_session.cache_clear()


@lru_cache(maxsize=1)
def native_session():
    import hf_xet

    return hf_xet.XetSession()


async def content_info(resource, value, *, sha256=False):
    if not valid_hash(value):
        raise ValueError("Invalid file hash")
    path = "/v1/hub/xet-files/" if sha256 else "/v1/files/"
    try:
        response = await client().head(path + value, headers=internal_headers(resource))
    except httpx.RequestError as exc:
        raise StorageUnavailable("Xet storage is unavailable") from exc
    if response.status_code == 404:
        return None
    file_id = response.headers.get("X-Xet-Hash") if sha256 else value
    if not response.is_success or not valid_hash(file_id):
        raise StorageUnavailable("Xet storage could not confirm the file")
    try:
        return file_id, int(response.headers["Content-Length"])
    except (KeyError, ValueError) as exc:
        raise StorageUnavailable("Xet storage returned an invalid size") from exc


async def read_verified_range(resource, blob, start, end):
    headers = {
        **internal_headers(resource),
        "Range": f"bytes={start}-{end - 1}",
        "Accept-Encoding": "identity",
    }
    try:
        async with client().stream(
            "GET", f"/v1/hub/xet-files/{blob.sha256}/range", headers=headers
        ) as response:
            if response.status_code in {404, 405, 501}:
                return None
            if (
                response.status_code != 206
                or response.headers.get("Content-Range")
                != f"bytes {start}-{end - 1}/{blob.size}"
                or response.headers.get("ETag") != f'"{blob.sha256}"'
                or response.headers.get("X-Xet-Hash") != blob.xet_hash
            ):
                raise StorageUnavailable("Xet storage returned an invalid range")
            data = bytearray()
            async for chunk in response.aiter_raw(chunk_size=64 * 1024):
                if len(data) + len(chunk) > end - start:
                    raise StorageUnavailable("Xet storage returned an oversized range")
                data.extend(chunk)
    except httpx.RequestError as exc:
        raise StorageUnavailable("Xet storage is unavailable") from exc
    if len(data) != end - start:
        raise StorageUnavailable("Xet storage returned a truncated range")
    return bytes(data)


class RepositoryFile:
    """Read an authorized repository file from a preview worker."""

    def __init__(self, resource, blob):
        self.resource = resource
        self.blob = blob
        self.loop = asyncio.get_running_loop()

    async def verified_range(self, start, end):
        return await read_verified_range(self.resource, self.blob, start, end)

    def stream(self, start=None, end=None):
        return stream_content(
            self.resource, self.blob.xet_hash, self.blob.size, start, end
        )

    async def _read_ranges(self, start, end):
        parts = []
        while start < end:
            batch_end = min(
                end, start + PREVIEW_RANGE_CONCURRENCY * VERIFIED_RANGE_MAX_BYTES
            )
            ranges = [
                (offset, min(offset + VERIFIED_RANGE_MAX_BYTES, end))
                for offset in range(start, batch_end, VERIFIED_RANGE_MAX_BYTES)
            ]
            batch = await asyncio.gather(
                *(self.verified_range(*interval) for interval in ranges)
            )
            for (_, stop), part in zip(ranges, batch):
                if part is None:
                    return parts, start
                parts.append(part)
                start = stop
        return parts, start

    def read(self, start, length):
        # Arrow reads synchronously, while the shared CAS client runs on the ASGI loop.
        end = start + length
        parts, position = asyncio.run_coroutine_threadsafe(
            self._read_ranges(start, end), self.loop
        ).result()
        if position < end:
            parts.append(read_range(self.stream, position, end - position))
        return b"".join(parts)


def stream_content(resource, file_id, size, start=None, end=None):
    import hf_xet

    if size == 0:
        return
    token, expires = token_for(resource, "kohakuhub")
    with native_session().new_download_stream_group(
        endpoint=cfg.xet.endpoint, token=token, token_expiry_unix_secs=expires
    ) as group:
        stream = group.download_stream(hf_xet.XetFileInfo(file_id, size), start, end)
        try:
            yield from stream
        finally:
            stream.cancel()


def copy_content(source, target, file_id, size):
    with tempfile.NamedTemporaryFile() as destination:
        for chunk in stream_content(source, file_id, size):
            destination.write(chunk)
        if destination.tell() != size:
            raise ValueError("Incomplete Xet download")
        destination.flush()
        return upload_file(target, destination.name)


def upload_file(resource, path, *, with_sha256=False, isolate_staging=False):
    import hf_xet

    token, expires = token_for(resource, "kohakuhub", write=True)
    staging = (
        tempfile.TemporaryDirectory(prefix="kohakuhub-xet-upload-")
        if isolate_staging
        else nullcontext()
    )
    with staging as directory:
        if directory is None:
            session = native_session()
        else:
            # Unfinished commits leave resumable metadata. A separate HTTP PUT
            # must not publish metadata from an earlier request or another bucket.
            config = hf_xet.XetConfig().with_config("data.staging_subdir", directory)
            session = hf_xet.XetSession(config=config)
        with session.new_upload_commit(
            endpoint=cfg.xet.endpoint, token=token, token_expiry_unix_secs=expires
        ) as commit:
            digest_mode = hf_xet.COMPUTE_SHA256 if with_sha256 else hf_xet.SKIP_SHA256
            upload = commit.start_upload_file(path, sha256=digest_mode)
        return upload.result().xet_info.hash


def materialize_lfs(resource, file_id, sha256, size, bucket, key):
    from kohakuhub.utils.s3 import get_s3_client

    digest = hashlib.sha256()
    with tempfile.TemporaryFile() as data:
        try:
            for chunk in stream_content(resource, file_id, size):
                digest.update(chunk)
                data.write(chunk)
            if data.tell() != size or digest.hexdigest() != sha256:
                raise StorageUnavailable(
                    "Xet content does not match the Git LFS digest"
                )
            data.seek(0)
            with closing(get_s3_client()) as s3:
                s3.upload_fileobj(data, bucket, key)
        except StorageUnavailable:
            raise
        except Exception as exc:
            raise StorageUnavailable(
                "Could not materialize the Git LFS compatibility object"
            ) from exc
