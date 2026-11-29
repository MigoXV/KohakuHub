# 安装与配置

当前版本使用 Poetry 管理 Python，使用 pnpm 构建 `src/web`，由 FastAPI 统一提供 React 页面和 API。

完整配置、Docker 部署、本地启动、公开地址和排查方式见 [部署指南](./deployment.md)。

```bash
poetry env use python3.10
poetry install
poetry run python scripts/generate_docker_compose.py
docker compose up -d --build
```

Docker 构建会生成并包含前端。应用默认访问地址为 `http://localhost:28080`，管理界面为 `/admin/`，接口文档为 `/api/docs`。

本地开发请先配置可用的数据库、对象存储和 lakeFS，然后运行：

```bash
pnpm --dir src/web install --frozen-lockfile
pnpm --dir src/web run build
poetry run python scripts/run_migrations.py
poetry run kohaku-hub serve
```
