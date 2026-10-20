# 部署 KohakuHub

用户界面、管理界面与 API 由同一个 FastAPI 服务提供。React 前端位于 `src/web`，构建产物为 `src/web/dist`。Python 依赖由 Poetry 管理，前端依赖由 pnpm 管理。

## Docker

在仓库根目录运行：

```bash
poetry env use python3.10
poetry install
poetry run python scripts/generate_docker_compose.py
docker compose up -d --build
```

也可复制 `docker-compose.example.yml`，根据环境调整数据库、S3、lakeFS、公开地址与密钥。

Docker 使用多阶段构建：Node 阶段执行冻结依赖安装与前端构建；Python 阶段使用 Poetry 锁文件安装后端，并复制前端产物。宿主机不需要手动生成或挂载 `dist`。

应用服务名仍为 `hub-api`，对外映射 `28080:48888`。其他基础服务为 PostgreSQL、lakeFS 和 MinIO，或配置对应的外部服务。

| 入口 | 地址 |
| --- | --- |
| 用户界面 | `http://localhost:28080/` |
| 管理界面 | `http://localhost:28080/admin/` |
| 用户文档 | `http://localhost:28080/docs` |
| Swagger | `http://localhost:28080/api/docs` |
| 健康检查 | `http://localhost:28080/health` |

容器启动时继续等待 lakeFS、初始化凭据和执行数据库迁移。`KOHAKU_HUB_WORKERS` 指定 Uvicorn 进程数；启动脚本用当前 Python 解释器直接进入 Uvicorn，使停止信号能够到达服务进程。

```bash
docker compose logs -f hub-api
```

## 本地运行

开发环境使用 Python 3.10、Poetry 2.2、Node.js 24 和 pnpm 10。

```bash
poetry env use python3.10
poetry install
pnpm --dir src/web install --frozen-lockfile
pnpm --dir src/web run build
poetry run python scripts/run_migrations.py
poetry run kohaku-hub serve --host 127.0.0.1 --port 48888
```

启动前根据 `config-example.toml` 配置可访问的数据库、S3 和 lakeFS。默认配置文件为 `config.toml`，`HUB_CONFIG` 可指定其他文件。`KOHAKU_HUB_*` 环境变量优先于文件。

需要前端热更新时，可以另行运行 `pnpm --dir src/web run dev`。开发代理转发至 `http://127.0.0.1:48888`；标准运行和后端调试均先构建前端。VS Code 的服务调试配置会自动执行构建任务。

## 客户端

Hugging Face 客户端、Git 和浏览器使用相同应用入口：

```python
from huggingface_hub import HfApi

api = HfApi(endpoint="http://localhost:28080")
```

`KOHAKU_HUB_BASE_URL` 应设为客户端实际访问的应用地址；`KOHAKU_HUB_S3_PUBLIC_ENDPOINT` 应设为客户端可访问的对象存储地址。大文件下载和 LFS 可能直接使用 S3 的预签名地址。

## 路由与缓存

已注册 API、Git/LFS 和下载路由优先处理。浏览器深层页面刷新返回 React 入口；未知 API、协议请求和静态资源返回 404。带内容哈希的 `/assets/` 资源支持长期缓存、ETag、HEAD 与 Range。

`/docs` 供用户文档使用，Swagger 与 ReDoc 分别位于 `/api/docs`、`/api/redoc`，OpenAPI 位于 `/openapi.json`。

## 验证与排查

```bash
poetry check --lock
pnpm --dir src/web run lint
pnpm --dir src/web run build
poetry run pytest tests -q
poetry run python scripts/benchmark_web.py --url http://localhost:28080 --seconds 60
```

前端产物缺失时，后端会在启动阶段提示构建命令。页面使用旧资源时先重新构建，并确认运行的是当前镜像；API 返回 404 时检查实际接口路径和方法。S3 或 lakeFS 初始化失败应检查地址、凭据和服务日志。
