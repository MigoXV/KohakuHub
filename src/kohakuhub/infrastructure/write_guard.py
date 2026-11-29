"""发布锁：PostgreSQL advisory lock；SQLite 同数据库目录的跨进程锁。"""

import asyncio
import hashlib
import time
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path

from peewee import SqliteDatabase


@contextmanager
def publication_session():
    """Provide a dedicated PostgreSQL session for a chain of nested locks."""
    from kohakuhub.db import db

    if isinstance(db, SqliteDatabase):
        yield None
        return
    connection = db._connect()
    try:
        connection.autocommit = True
        yield connection
    finally:
        connection.close()


@asynccontextmanager
async def publication_guard(
    repo_id: int, branch: str, timeout_seconds: float = 60, *, session=None
):
    from kohakuhub.db import db

    key = hashlib.sha256(f"{repo_id}:{branch}".encode()).digest()
    handle = connection = None
    acquired = False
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
            connection = session if session is not None else db._connect()
            if session is None:
                connection.autocommit = True
            lock_id = int.from_bytes(key[:8], "big", signed=True)
            while True:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_try_advisory_lock(%s)", (lock_id,))
                    acquired = cursor.fetchone()[0]
                    if acquired:
                        break
                if time.monotonic() > deadline:
                    raise TimeoutError("Publication lock timed out")
                await asyncio.sleep(0.02)
        yield
    finally:
        if handle:
            handle.close()
        if session is not None and acquired:
            with session.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_unlock(%s)", (lock_id,))
        elif connection is not None and session is None:
            connection.close()
