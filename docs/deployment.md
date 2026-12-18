# 部署 KohakuHub

`hub-web` 是 Fastify 服务，托管用户与管理界面并转发同源请求。`hub-api` 是 FastAPI 服务，负责业务、协议和存储访问。两者独立构建和发布。

## Docker

在仓库根目录运行：

```bash
poetry env use python3.10
poetry install
poetry run python scripts/generate_docker_compose.py
docker compose -f docker/docker-compose.yml up -d --build
```

也可复制 `docker/docker-compose.example.yml`，根据环境调整数据库、S3、lakeFS、公开地址与密钥。

API 镜像从 `docker/Dockerfile` 构建。Web 镜像从 `docker/Dockerfile.web` 构建，包含 React 的 `dist` 与 Fastify 的 `dist-server`。

Compose 把 `28080` 映射到 `hub-web:8080`。同一网络内的 `hub-api:48888` 可供 Web 转发或内部 SDK 调用。

已有 Nginx 入口时，可以让页面和静态资源进入 Fastify，让 API、Git/LFS 和大文件流量从同一域名直接进入 FastAPI。路由配置由当前 Web 构建生成。[生产入口配置](deployment/production.md#ssl--domain)

| 入口 | 地址 |
| --- | --- |
| 用户界面 | `http://localhost:28080/` |
| 管理界面 | `http://localhost:28080/admin/` |
| 用户文档 | `http://localhost:28080/docs` |
| Swagger | `http://localhost:28080/api/docs` |
| Web 健康检查 | `http://localhost:28080/healthz` |
| API 健康检查 | `http://localhost:28080/health` |

API 容器启动时等待 lakeFS、初始化凭据和执行数据库迁移。`KOHAKU_HUB_WORKERS` 指定 Uvicorn 进程数。日志可按服务查询。

```bash
docker compose -f docker/docker-compose.yml logs -f hub-web hub-api
```

单独发布 Web 时，可以保留运行中的 API。

```bash
docker compose -f docker/docker-compose.yml up -d --no-deps --build hub-web
```

## 本地运行

开发环境使用 Python 3.10、Poetry 2.2、Node.js 24 和 pnpm 10。

```bash
poetry env use python3.10
poetry install
pnpm --dir src/web install --frozen-lockfile
pnpm --dir src/web run build:release
poetry run python scripts/run_migrations.py
KOHAKU_HUB_BASE_URL=http://127.0.0.1:8080 poetry run kohaku-hub serve --host 127.0.0.1 --port 48888
```

在另一个终端启动 Web。

```bash
KOHAKU_WEB_HOST=127.0.0.1 pnpm --dir src/web run start
```

启动前根据 `config-example.toml` 配置可访问的数据库、S3 和 lakeFS。默认配置文件为 `config.toml`，`HUB_CONFIG` 可指定其他文件。`KOHAKU_HUB_*` 环境变量优先于文件。

前端热更新使用 `pnpm --dir src/web run dev`，Vite 默认监听 `5173` 并转发到 `http://127.0.0.1:48888`。VS Code 提供独立的 API 和 Web 调试入口。

## 客户端

Hugging Face 客户端、Git 和浏览器使用相同应用入口：

```python
from huggingface_hub import HfApi

api = HfApi(endpoint="http://localhost:28080")
```

`KOHAKU_HUB_BASE_URL` 是客户端实际访问的应用地址。`KOHAKU_HUB_INTERNAL_BASE_URL` 用于 API 的内部文件读取，Compose 默认为 `http://127.0.0.1:48888`。`KOHAKU_HUB_S3_PUBLIC_ENDPOINT` 是客户端可访问的对象存储地址。大文件下载和 LFS 可能直接使用 S3 的预签名地址。

更换 S3 协议时，一起核对 Hub 的 `KOHAKU_HUB_S3_ENDPOINT`、`KOHAKU_HUB_S3_PUBLIC_ENDPOINT`、lakeFS 的 `LAKEFS_BLOCKSTORE_S3_ENDPOINT` 和 Shardline 的 `SHARDLINE_S3_ENDPOINT`。各服务可使用不同主机名，协议和端口须与各自实际访问的存储入口一致。Shardline 2.1.0 访问 HTTP 存储时还需 `SHARDLINE_S3_ALLOW_HTTP=true`。HTTP 传输明文，只在可信网络内使用。保留原有桶、数据卷、索引和访问凭据。

`KOHAKU_WEB_API_UPSTREAM` 是 Fastify 转发使用的 HTTP 地址。`KOHAKU_WEB_HOST` 和 `KOHAKU_WEB_PORT` 默认分别为 `0.0.0.0` 和 `8080`。设置自定义 `KOHAKU_HUB_API_BASE` 时，两个服务使用相同的值。若前面还有 TLS 代理，用 `KOHAKU_WEB_TRUST_PROXY` 指定可信代理的 IP 或 CIDR，多个地址用逗号分隔。

## 路由与缓存

已注册 API、Git/LFS 和下载路由优先处理。浏览器深层页面刷新返回 React 入口；未知 API、协议请求和静态资源返回 404。带内容哈希的 `/assets/` 资源支持长期缓存、ETag、HEAD 与 Range。

`/docs` 供用户文档使用，Swagger 与 ReDoc 分别位于 `/api/docs`、`/api/redoc`，OpenAPI 位于 `/openapi.json`。

## 验证与排查

如果浏览器能打开仓库，但 `hf download` 提示 `CERTIFICATE_VERIFY_FAILED`，检查文件下载重定向的目标主机，并在实际客户端核对其证书信任链。避免将含签名参数的下载地址写入公开日志。切换存储后，可在设置了 `HF_ENDPOINT` 的终端分别下载普通文件、原生 Xet 文件和同一文件的兼容副本。以下命令使用仓库中实际存在的文件路径。

```bash
check_dir=$(mktemp -d)
hf download "$REPO_ID" "$TEXT_FILE" --local-dir "$check_dir/plain" --force-download
hf download "$REPO_ID" "$WEIGHT_FILE" --local-dir "$check_dir/native" --force-download
HF_HUB_DISABLE_XET=1 hf download "$REPO_ID" "$WEIGHT_FILE" --local-dir "$check_dir/lfs" --force-download
sha256sum "$check_dir/native/$WEIGHT_FILE" "$check_dir/lfs/$WEIGHT_FILE"
```

两个摘要都应与文件树中的 LFS SHA-256 一致。通过原生客户端日志确认实际发出了 Xet 重建和分段下载请求。单看下载成功无法判断是否走了兼容路径。

```bash
poetry check --lock
pnpm --dir src/web run lint
pnpm --dir src/web run test:server
pnpm --dir src/web run build:release
poetry run pytest tests -q
poetry run python scripts/verify_services.py --web
poetry run python scripts/benchmark_web.py --url http://localhost:28080 --seconds 60
```

同源入口的大文件基准覆盖单机回环和独立千兆客户端，记录上传、下载、首字节、CPU 和小请求尾延迟。[分流实测与复测方法](validation/web-split-ingress.md)

Web 启动时校验两个 React 入口。若 `/healthz` 返回 200 而 `/health` 返回 502，检查 `KOHAKU_WEB_API_UPSTREAM`、网络和 API 日志。S3 或 lakeFS 初始化失败时检查地址、凭据和服务日志。
