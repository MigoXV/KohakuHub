"""提交恢复和物理清理状态；只暴露标识与状态，不返回异常正文或凭据。"""

from fastapi import APIRouter, Depends
from kohakuhub.api.admin.utils import verify_admin_token
from kohakuhub.application.cleanup import retry_cleanup
from kohakuhub.application.commits import recover_operations
from kohakuhub.db import CleanupTask, WriteOperation

router = APIRouter(dependencies=[Depends(verify_admin_token)])


@router.get("/operations")
async def operation_status():
    return {
        "writes": [
            {
                "id": r.operation_id,
                "repository": r.repository.full_id,
                "branch": r.branch,
                "state": r.state,
                "error": r.error,
            }
            for r in WriteOperation.select()
            .order_by(WriteOperation.created_at.desc())
            .limit(100)
        ],
        "cleanup": [
            {
                "id": r.task_id,
                "repository": r.full_id,
                "state": r.state,
                "attempts": r.attempts,
                "error": r.error,
            }
            for r in CleanupTask.select()
            .order_by(CleanupTask.created_at.desc())
            .limit(100)
        ],
    }


@router.post("/operations/retry")
async def repair_operations():
    await recover_operations()
    await retry_cleanup()
    return await operation_status()
