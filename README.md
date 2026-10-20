# KohakuHub

KohakuHub 是可自行部署的模型和数据集托管平台，支持 Hugging Face Hub 兼容 API、Git/LFS、版本管理、组织协作、存储配额和数据集预览。

前端采用 React、TypeScript、Vite 和 pnpm，后端采用 FastAPI 与 Poetry。用户界面与管理界面沿用原有页面布局、主题、图标和品牌资源，在同一工程中构建，由 FastAPI 同源提供页面与 API。

## 工程结构

```text
src/
├── kohakuhub/           # Python 后端
│   ├── commands/app.py  # Typer 命令行入口
│   ├── main.py          # 业务 ASGI 应用
│   ├── web/             # FastAPI 静态托管
│   ├── api/             # 仓库、Git/LFS、管理接口
│   ├── auth/            # 认证和权限
│   └── datasetviewer/   # 数据集解析
└── web/                 # React 前端
    ├── src/hub/         # 用户界面
    ├── src/admin/       # 管理界面
    ├── src/shared/      # 状态模型、路由、React 控件与原有主题
    ├── public/          # 品牌资源与文档
    ├── e2e/             # Playwright 浏览器回归
    └── dist/            # 构建产物
```

首页和管理登录页直接加载，其他页面按路由延迟加载。文件上传、CodeMirror、Markdown、Mermaid、数据集预览与管理操作继续使用既有业务协议。

## 安装与启动

开发依赖为 Python 3.10、Poetry 2.2、Node.js 24 和 pnpm 10。Python 版本范围为 `>=3.10,<3.13`，依赖锁定在 `poetry.lock` 和 `src/web/pnpm-lock.yaml`。

```bash
poetry env use python3.10
poetry install
pnpm --dir src/web install --frozen-lockfile
pnpm --dir src/web run build
```

复制 `config-example.toml` 为 `config.toml`，配置 S3、lakeFS、数据库和认证参数。数据库迁移和启动均在 Poetry 环境运行：

```bash
poetry run python scripts/run_migrations.py
poetry run kohaku-hub serve --host 127.0.0.1 --port 48888
```

也可使用原有 ASGI 入口：

```bash
poetry run uvicorn kohakuhub.main:app --host 127.0.0.1 --port 48888
```

| 地址 | 用途 |
| --- | --- |
| `/` | 用户界面 |
| `/admin/` | 管理界面 |
| `/docs` | 用户文档 |
| `/api/docs` | Swagger 接口文档 |
| `/api/redoc` | ReDoc 接口文档 |
| `/openapi.json` | OpenAPI 描述 |
| `/health` | 健康检查 |

标准运行入口是后端。启动前必须存在 `src/web/dist/index.html`；构建缺失时服务会明确提示修复命令。直接刷新仓库、文件和管理页时返回 React 页面；不存在的 API 和静态资源保持 404。

## 开发与调试

VS Code 中选择 `.venv/bin/python` 为解释器。“KohakuHub 服务”调试配置会先执行 `web: build`，所有调试配置均读取根目录 `.env`。

需要前端热更新时另行启动 Vite：

```bash
pnpm --dir src/web run dev
```

开发代理将 API、组织接口、Git/LFS 和文件下载转发到 `http://127.0.0.1:48888`。生产和常规后端调试使用构建后的页面。

```bash
poetry run kohaku-hub --help
poetry run kohaku-hub build-web
```

## Docker 部署

镜像通过多阶段构建生成 React 前端，使用 Poetry 安装后端，并将 `src/web/dist` 一起打包。应用仅需一个 FastAPI 服务。

```bash
poetry run python scripts/generate_docker_compose.py
docker compose up -d --build
```

也可复制 `docker-compose.example.yml` 为 `docker-compose.yml` 并修改配置。应用端口 `28080` 映射到容器内的 `48888`，访问 `http://localhost:28080` 与 `http://localhost:28080/admin/`。

容器继续负责等待 lakeFS、初始化凭据和执行数据库迁移。`KOHAKU_HUB_WORKERS` 控制服务进程数，Uvicorn 直接接收容器停止信号。

## 配置

默认读取 `config.toml`，也可通过 `HUB_CONFIG` 指定 TOML 文件。环境变量覆盖文件中的对应设置。

| 环境变量 | 用途 |
| --- | --- |
| `KOHAKU_HUB_BASE_URL` | 公开应用地址 |
| `KOHAKU_HUB_DB_BACKEND` / `KOHAKU_HUB_DATABASE_URL` | SQLite 或 PostgreSQL 配置 |
| `KOHAKU_HUB_S3_ENDPOINT` / `KOHAKU_HUB_S3_PUBLIC_ENDPOINT` | 后端与客户端访问的 S3 地址 |
| `KOHAKU_HUB_S3_ACCESS_KEY` / `KOHAKU_HUB_S3_SECRET_KEY` | S3 凭据 |
| `KOHAKU_HUB_S3_BUCKET` | 对象存储桶 |
| `KOHAKU_HUB_LAKEFS_ENDPOINT` | lakeFS 地址 |
| `KOHAKU_HUB_LAKEFS_ACCESS_KEY` / `KOHAKU_HUB_LAKEFS_SECRET_KEY` | lakeFS 凭据 |
| `KOHAKU_HUB_SESSION_SECRET` | 用户会话密钥 |
| `KOHAKU_HUB_ADMIN_SECRET_TOKEN` | 管理令牌 |
| `KOHAKU_HUB_DATABASE_KEY` | 外部访问令牌加密密钥 |
| `KOHAKU_HUB_INVITATION_ONLY` | 邀请注册模式 |
| `KOHAKU_HUB_DISABLE_DATASET_VIEWER` | 是否禁用数据集预览 |

完整配置见 [config-example.toml](config-example.toml)。

## 验证

```bash
poetry check --lock
pnpm --dir src/web run lint
pnpm --dir src/web run build
poetry run pytest tests -q
pnpm --dir src/web exec playwright install chromium
```

启动本地前端后指定实际地址运行浏览器测试：

```bash
KOHAKU_WEB_TEST_URL=http://127.0.0.1:5173 pnpm --dir src/web run test:e2e
```

浏览器回归使用固定 API 数据验证页面和交互。后端测试使用临时 SQLite，跳过外部 S3 初始化，检查实际认证接口、路由和静态托管。

对运行中的实例执行只读并发测试：

```bash
poetry run python scripts/benchmark_web.py --url http://127.0.0.1:48888 --concurrency 16 --requests 1000 --seconds 60
```

基准记录首页、管理页、资源、健康检查、站点配置和未知 API 的状态码、吞吐量及延迟分位数。它不代表 Git/LFS、对象存储或 lakeFS 的性能。

## 许可证

核心项目采用 AGPL-3.0。数据集预览部分继续遵循 Kohaku Software License，移植后的前端声明保留在 `src/web/src/hub/components/DatasetViewer/LICENSE`。详见 [LICENSE](LICENSE) 与 [LICENSING.md](LICENSING.md)。
