from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from threading import Barrier
from types import SimpleNamespace

import hf_xet
import pytest

from kohakuhub.infrastructure import xet


def test_isolated_upload_staging_is_cleaned_after_failure_and_keeps_uploads_separate(
    monkeypatch, tmp_path
):
    source = tmp_path / "payload.wav"
    source.write_bytes(b"wav")
    directories = []
    concurrent_uploads = Barrier(2)

    class Session:
        def __init__(self, config):
            self.directory = Path(config.get("data.staging_subdir"))
            assert self.directory.is_dir()
            assert not list(self.directory.iterdir())
            directories.append(self.directory)

        @contextmanager
        def new_upload_commit(self, *, token, **_):
            def start_upload_file(path, **_):
                assert Path(path).read_bytes() == b"wav"
                (self.directory / "pending.mdb").touch()
                return SimpleNamespace(
                    result=lambda: SimpleNamespace(xet_info=SimpleNamespace(hash=token))
                )

            yield SimpleNamespace(start_upload_file=start_upload_file)
            if token == "rejected":
                raise RuntimeError("Shard publication failed")
            concurrent_uploads.wait(timeout=5)
            assert (self.directory / "pending.mdb").exists()

    monkeypatch.setattr(xet, "token_for", lambda resource, *a, **kw: (resource, 60))
    monkeypatch.setattr(hf_xet, "XetSession", Session)

    def upload(scope):
        return xet.upload_file(scope, source, isolate_staging=True)

    with pytest.raises(RuntimeError, match="Shard publication failed"):
        upload("rejected")
    assert not directories[0].exists()

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert list(executor.map(upload, ["first", "second"])) == ["first", "second"]

    assert len(set(directories)) == 3
    assert all(not path.exists() for path in directories)
