"""发布锁：PostgreSQL advisory lock；SQLite 同数据库目录的跨进程锁。"""

import asyncio
import hashlib
import time
from contextlib import asynccontextmanager
from pathlib import Path

from peewee import SqliteDatabase


@asynccontextmanager
async def publication_guard(repo_id: int, branch: str, timeout_seconds: float = 60):
    from kohakuhub.db import db

    key = hashlib.sha256(f"{repo_id}:{branch}".encode()).digest()
    handle = connection = None
    deadline = time.monotonic() + timeout_seconds
    try:
        if isinstance(db, SqliteDatabase):
            import fcntl

            directory = Path(db.database).resolve().parent / ".hub-locks"
            directory.mkdir(exist_ok=True)
            handle = (directory / key.hex()).open("a")
            while True:
                try:
                    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError:
                    if time.monotonic() > deadline:
                        raise TimeoutError("Publication lock timed out")
                    await asyncio.sleep(0.02)
        else:
            connection = db._connect()
            connection.autocommit = True
            lock_id = int.from_bytes(key[:8], "big", signed=True)
            while True:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_try_advisory_lock(%s)", (lock_id,))
                    if cursor.fetchone()[0]:
                        break
                if time.monotonic() > deadline:
                    raise TimeoutError("Publication lock timed out")
                await asyncio.sleep(0.02)
        yield
    finally:
        if handle:
            handle.close()
        if connection:
            connection.close()
