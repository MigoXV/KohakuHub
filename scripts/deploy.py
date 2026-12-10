#!/usr/bin/env python3
"""Deploy KohakuHub using Docker Compose.

前端由 Docker 多阶段构建生成，FastAPI 同时提供页面与 API。
"""

import platform
import subprocess
import sys
from pathlib import Path


def run_command(cmd: list[str], cwd: Path | None = None, description: str = ""):
    """Run a command and exit if it fails."""
    if description:
        print(f"\n{'=' * 60}")
        print(f"  {description}")
        print(f"{'=' * 60}")

    print(f"Running: {' '.join(cmd)}")
    if cwd:
        print(f"  in: {cwd}")

    # Use shell=True on Windows (npm is npm.cmd), False on Unix
    use_shell = platform.system() == "Windows"

    result = subprocess.run(cmd, cwd=cwd, shell=use_shell)

    if result.returncode != 0:
        print(f"\n❌ Command failed with exit code {result.returncode}")
        sys.exit(result.returncode)

    print(f"✓ {description or 'Command'} completed")


def main():
    """Main function."""
    root_dir = Path(__file__).parent.parent

    print("\nKohakuHub Deployment")
    print("=" * 60)

    # Docker 构建包含 React 前端，不再依赖宿主机上的 Node.js 构建产物。
    run_command(
        [
            "docker", "compose", "-f",
            str(root_dir / "docker" / "docker-compose.yml"),
            "up", "-d", "--build",
        ],
        cwd=root_dir,
        description="Starting Docker containers",
    )

    print("\n" + "=" * 60)
    print("[OK] KohakuHub deployed successfully!")
    print("=" * 60)
    print("\nAccess Points:")
    print("   Main UI:    http://localhost:28080")
    print("   Admin UI:   http://localhost:28080/admin")
    print("   API:        http://localhost:28080/api")
    print("   API Docs:   http://localhost:28080/api/docs")
    print("\nTip: View logs with: docker compose -f docker/docker-compose.yml logs -f")


if __name__ == "__main__":
    main()
