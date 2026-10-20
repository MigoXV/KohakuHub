"""使用 Poetry 运行的开发与服务命令。"""

import logging
import subprocess
from pathlib import Path

import typer

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)
app = typer.Typer(help="KohakuHub 模型与数据集托管服务", no_args_is_help=True)


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", envvar="KOHAKU_HUB_HOST", help="监听地址"),
    port: int = typer.Option(
        48888, envvar="KOHAKU_HUB_PORT", min=1, max=65535, help="HTTP 端口"
    ),
    workers: int = typer.Option(
        1, envvar="KOHAKU_HUB_WORKERS", min=1, help="服务进程数量"
    ),
) -> None:
    """启动 API 和前端静态资源服务；请先构建 src/web。"""
    import uvicorn

    logger.info("启动 KohakuHub：http://%s:%s", host, port)
    uvicorn.run("kohakuhub.main:app", host=host, port=port, workers=workers)


@app.command("build-web")
def build_web() -> None:
    """构建 React 前端到 src/web/dist。"""
    web_dir = Path(__file__).resolve().parents[2] / "web"
    subprocess.run(["pnpm", "run", "build"], cwd=web_dir, check=True)


if __name__ == "__main__":
    app()
