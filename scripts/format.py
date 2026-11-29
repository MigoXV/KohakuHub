#!/usr/bin/env python3
"""通过 pnpm/Prettier 和 Poetry/Black 格式化前后端代码。"""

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

    # Use shell=True on Windows (pnpm uses pnpm.cmd), False on Unix
    use_shell = platform.system() == "Windows"

    result = subprocess.run(cmd, cwd=cwd, shell=use_shell)

    if result.returncode != 0:
        print(f"\n❌ Command failed with exit code {result.returncode}")
        sys.exit(result.returncode)

    print(f"✓ {description or 'Command'} completed")


def main():
    """Main function."""
    root_dir = Path(__file__).parent.parent
    web_dir = root_dir / "src" / "web"

    print("\nKohakuHub Code Formatter")
    print("=" * 60)

    run_command(
        ["pnpm", "run", "format"], cwd=web_dir, description="Formatting React code"
    )

    # Step 5: Format Python
    run_command(
        ["poetry", "run", "black", "src/kohakuhub", "scripts", "tests"],
        cwd=root_dir,
        description="Formatting Python code",
    )

    print("\n" + "=" * 60)
    print("[OK] All code formatted successfully!")
    print("=" * 60)


if __name__ == "__main__":
    main()
