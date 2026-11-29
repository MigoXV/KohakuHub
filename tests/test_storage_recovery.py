"""真实存储上注入投影故障，验证已发布内容与恢复索引的边界。"""

import os
import subprocess
import sys

import pytest

pytestmark = pytest.mark.skipif(
    not os.getenv("HF_VERIFY_SERVER_ENV"), reason="需要显式指定隔离存储服务环境文件"
)


def test_published_content_survives_projection_failure_and_is_repaired():
    script = """
import asyncio,json,os,uuid
from pathlib import Path
settings=json.loads(Path(os.environ['HF_VERIFY_SERVER_ENV']).read_text());os.environ.update(settings)
from huggingface_hub import HfApi
from kohakuhub.db import init_db,Repository,User,File,Commit,WriteOperation
from kohakuhub.application import commits
from kohakuhub.domain.commits import parse_commit
from kohakuhub.utils.lakefs import get_lakefs_client,lakefs_repo_name
from kohakuhub.lakefs_rest_client import close_lakefs_rest_client
actors=json.loads(Path(os.environ['HF_VERIFY_ACTORS']).read_text());a=next(iter(actors.values()))
api=HfApi(endpoint=settings['KOHAKU_HUB_BASE_URL'],token=a['token'])
rid=a['username']+'/recovery-'+uuid.uuid4().hex[:8]
api.create_repo(rid,private=True)
init_db()
async def run():
 repo=Repository.get(Repository.full_id==rid);actor=User.get(User.username==a['username']);client=get_lakefs_client()
 original=commits.project_commit
 async def fail_projection(*args,**kwargs):raise RuntimeError('injected projection outage')
 commits.project_commit=fail_projection
 try:
  request=parse_commit(b'{"key":"header","value":{"summary":"recover"}}\\n{"key":"file","value":{"path":"state.txt","encoding":"utf-8","content":"published"}}')
  oid=await commits.execute_commit(repo,actor,lakefs_repo_name('model',rid),'main',request,client)
  record=WriteOperation.get(WriteOperation.repository==repo)
  assert record.state=='projection_pending'
  assert await client.get_object(repository=lakefs_repo_name('model',rid),ref='main',path='state.txt')==b'published'
 finally:commits.project_commit=original
 await commits.recover_operations()
 record=WriteOperation.get_by_id(record.id)
 assert record.state=='completed',record.error
 assert File.get(File.repository==repo).is_deleted is False
 assert Commit.select().where((Commit.repository==repo)&(Commit.commit_id==oid)).exists()
 await close_lakefs_rest_client()
try:asyncio.run(run())
finally:api.delete_repo(rid)
print('recovery-ok')
"""
    result = subprocess.run(
        [sys.executable, "-c", script], capture_output=True, text=True
    )
    assert result.returncode == 0, result.stderr[-3000:]
    assert "recovery-ok" in result.stdout
