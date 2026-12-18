"""KohakuHub 的 Typer 入口；通过 Poetry 运行服务和开发命令。"""

import logging
import subprocess
from pathlib import Path

import typer

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)
app = typer.Typer(help="KohakuHub 模型与数据集托管服务", no_args_is_help=True)


@app.command()
def serve(
    host: str = typer.Option("0.0.0.0", envvar="KOHAKU_HUB_HOST", help="监听地址"),
    port: int = typer.Option(
        48888, envvar="KOHAKU_HUB_PORT", min=1, max=65535, help="HTTP 端口"
    ),
    workers: int = typer.Option(
        1, envvar="KOHAKU_HUB_WORKERS", min=1, help="服务进程数量"
    ),
) -> None:
    """启动 KohakuHub API 服务。"""
    import uvicorn

    logger.info("启动 KohakuHub：http://%s:%s", host, port)
    uvicorn.run("kohakuhub.main:app", host=host, port=port, workers=workers)


@app.command("build-web")
def build_web() -> None:
    """构建 React 页面与 Fastify Web 服务。"""
    web_dir = Path(__file__).resolve().parents[2] / "web"
    subprocess.run(["pnpm", "run", "build:release"], cwd=web_dir, check=True)


@app.command("repair-storage")
def repair_storage() -> None:
    """恢复未完成提交并重试仓库物理清理；输出任务状态，不输出凭据。"""
    import asyncio
    import json
    from kohakuhub.db import init_db, CleanupTask, WriteOperation
    from kohakuhub.application.cleanup import retry_cleanup
    from kohakuhub.application.commits import recover_operations
    from kohakuhub.lakefs_rest_client import close_lakefs_rest_client

    init_db()

    async def repair():
        try:
            await recover_operations()
            await retry_cleanup()
        finally:
            await close_lakefs_rest_client()

    asyncio.run(repair())
    typer.echo(
        json.dumps(
            {
                "cleanup": [
                    {"id": r.task_id, "state": r.state, "attempts": r.attempts}
                    for r in CleanupTask.select()
                ],
                "writes": [
                    {"id": r.operation_id, "state": r.state}
                    for r in WriteOperation.select().where(
                        WriteOperation.state.not_in(["completed", "failed"])
                    )
                ],
            }
        )
    )


@app.command("xet-migration-status")
def xet_migration_status(
    limit: int = typer.Option(50, min=0, max=1000, help="最多列出的失败记录数"),
) -> None:
    """查看已发布 LFS 对象的 Xet 迁移状态。"""
    import json
    from kohakuhub.application.xet_migration import migration_status
    from kohakuhub.db import db

    with db.connection_context():
        typer.echo(json.dumps(migration_status(limit), default=str, ensure_ascii=False))


@app.command("xet-migrate-weights")
def xet_migrate_weights(
    manifest: Path = typer.Argument(..., exists=True, dir_okay=False, readable=True),
    apply: bool = typer.Option(False, "--apply", help="执行迁移，默认仅核对清单"),
) -> None:
    """按 JSON 清单校验并迁移已发布的模型权重，逐行输出结果。"""
    import asyncio
    import json

    from pydantic import TypeAdapter
    from kohakuhub.application.xet_migration import (
        InvalidLfsObject,
        WeightTarget,
        migrate_weights,
    )
    from kohakuhub.db import db
    from kohakuhub.infrastructure.xet import close_client

    async def run():
        failed = False
        try:
            async for result in migrate_weights(targets, apply=apply):
                typer.echo(json.dumps(result, ensure_ascii=False))
                failed |= result["status"] == "failed"
        finally:
            await close_client()
        if failed:
            raise typer.Exit(1)

    try:
        targets = TypeAdapter(list[WeightTarget]).validate_json(manifest.read_bytes())
        if not targets or len({(t.repo, t.path) for t in targets}) != len(targets):
            raise ValueError("清单不能为空或包含重复的仓库文件")
        with db.connection_context():
            asyncio.run(run())
    except (ValueError, InvalidLfsObject) as exc:
        raise typer.BadParameter(str(exc)) from exc


@app.command("reindex-discovery")
def reindex_discovery(
    batch_size: int = typer.Option(12, min=1, max=100, help="本轮最多处理的仓库数"),
) -> None:
    """补建和重试模型、数据集发现索引，输出本轮处理数及剩余数量。"""
    import asyncio
    import json

    from kohakuhub.application.discovery import pending_count, reindex_discovery
    from kohakuhub.db import db, init_db
    from kohakuhub.lakefs_rest_client import close_lakefs_rest_client

    async def run():
        try:
            attempted = await reindex_discovery(batch_size, retry_now=True)
            typer.echo(json.dumps({"attempted": attempted, "pending": pending_count()}))
        finally:
            await close_lakefs_rest_client()
            if not db.is_closed():
                db.close()

    init_db()
    asyncio.run(run())


if __name__ == "__main__":
    app()
