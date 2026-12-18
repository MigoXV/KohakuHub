# KohakuHub

KohakuHub 是可自行部署的模型和数据集托管平台，支持 Hugging Face Hub 兼容 API、Git/LFS、版本管理、组织协作、存储配额和数据集预览。

React 用户界面和管理界面由 Node.js 上的 Fastify 服务 `hub-web` 提供。Fastify 将同源请求转发给 `hub-api`，由 FastAPI 处理认证、仓库与存储。两个服务在同一仓库内开发，可分别构建、部署和回退。

## 工程结构

```text
src/
├── kohakuhub/           # Python 后端
│   ├── commands/        # Typer 命令行适配层
│   ├── main.py          # API 组装与资源生命周期
│   ├── api/             # HTTP 接口与协议适配
│   │   ├── router.py    # 路由注册总入口
│   │   ├── auth/        # 账户、会话与访问令牌接口
│   │   ├── public.py    # 根路径文件下载接口
│   │   ├── meta.py      # API 信息与健康检查
│   │   └── datasetviewer/ # 可选数据集预览接口，沿用原模块许可证
│   ├── domain/          # 五档角色、命名与提交输入规则
│   ├── application/     # 组织、提交、配额与回收生命周期
│   ├── infrastructure/  # 迁移、发布锁与不可变版本适配
│   ├── auth/            # 认证和权限
│   └── datasetviewer/   # 数据集解析
└── web/                 # React 界面与 Web 服务
    ├── server/          # Fastify 静态托管与协议转发
    ├── src/hub/         # 用户界面
    ├── src/admin/       # 管理界面
    ├── src/shared/      # 状态模型、路由、React 控件、顶栏与主题
    ├── public/          # 品牌资源与文档
    ├── e2e/             # Playwright 浏览器回归
    ├── dist/            # 浏览器构建产物
    └── dist-server/     # Fastify 构建产物
```

首页和管理登录页直接加载，其他页面按路由延迟加载。文件上传、CodeMirror、Markdown、Mermaid、数据集预览与管理操作继续使用既有业务协议。

当前 API 不增加 `v1` 目录或 URL 前缀。HF SDK、Git/LFS 和管理端已有各自的固定路径，统一由 `api/router.py` 注册；出现需要并行维护的第二版协议时，再明确版本边界。`auth/` 保留认证与权限实现，数据集解析仍由 `datasetviewer/` 拥有。`kohakuhub.commands` 负责命令行参数与输出，业务规则由各领域模块负责。

## 安装与启动

开发依赖为 Python 3.10、Poetry 2.2、Node.js 24 和 pnpm 10。Python 版本范围为 `>=3.10,<3.13`，依赖锁定在 `poetry.lock` 和 `src/web/pnpm-lock.yaml`。

```bash
poetry env use python3.10
poetry install
pnpm --dir src/web install --frozen-lockfile
pnpm --dir src/web run build:release
```

复制 `config-example.toml` 为 `config.toml`，配置 S3、lakeFS、数据库和认证参数。迁移数据库后启动 API，本地 Fastify 地址使用 `http://127.0.0.1:8080`。

```bash
poetry run python scripts/run_migrations.py
KOHAKU_HUB_BASE_URL=http://127.0.0.1:8080 poetry run kohaku-hub serve --host 127.0.0.1 --port 48888
```

另开终端启动 Fastify。

```bash
KOHAKU_WEB_HOST=127.0.0.1 pnpm --dir src/web run start
```

| 地址 | 用途 |
| --- | --- |
| `/` | 用户界面 |
| `/admin/` | 管理界面 |
| `/docs` | 用户文档 |
| `/api/docs` | Swagger 接口文档 |
| `/api/redoc` | ReDoc 接口文档 |
| `/openapi.json` | OpenAPI 描述 |
| `/healthz` | Web 进程健康检查 |
| `/health` | API 健康检查，经 Web 转发 |

API 也可用 `poetry run uvicorn kohakuhub.main:app` 独立启动。Fastify 提供浏览器路由刷新和静态资源缓存。客户端可继续使用同一个公开地址访问 Hub API、Git/LFS 和 Xet 接口。

数据集音频预览的 Opus 加速依赖服务端 PATH 中带 `libopus` 的 FFmpeg。API 镜像已包含该依赖。本机缺少编码器时，查看器会流式播放原格式。

## 开发与调试

VS Code 中选择 `.venv/bin/python` 为解释器。“KohakuHub API”与“KohakuHub Web”分别调试两个进程，均读取根目录 `.env`。Web 调试会先执行 `web: build`。

需要前端热更新时另行启动 Vite：

```bash
pnpm --dir src/web run dev
```

Vite 默认在 `5173` 提供页面，并把 API、组织接口、Git/LFS 和文件下载转发到 `http://127.0.0.1:48888`。使用 Vite 联调时可将 API 的 `KOHAKU_HUB_BASE_URL` 设为 Vite 地址。

```bash
poetry run kohaku-hub --help
poetry run python -m kohakuhub.commands.app --help
poetry run kohaku-hub build-web
```

## Docker 部署

`docker/Dockerfile` 构建 Python API 镜像，`docker/Dockerfile.web` 构建 Fastify 和 React 镜像。

```bash
poetry run python scripts/generate_docker_compose.py
docker compose -f docker/docker-compose.yml up -d --build
```

已有根目录 `docker-compose.yml` 的部署可重新运行生成脚本并选择迁移，生成的新配置位于 `docker/docker-compose.yml`，数据目录仍位于仓库根目录。原有配置如有手工修改，迁移后请核对新配置。

也可复制 `docker/docker-compose.example.yml` 为 `docker/docker-compose.yml` 并修改配置。公开端口 `28080` 映射到 `hub-web:8080`，API 在容器网络的 `hub-api:48888` 提供服务。只更新 Web 时运行 `docker compose -f docker/docker-compose.yml up -d --no-deps --build hub-web`。

API 容器继续负责等待 lakeFS、初始化凭据和执行数据库迁移。`KOHAKU_HUB_WORKERS` 控制 API 进程数。 [部署手册](docs/deployment.md)

## 配置

默认读取 `config.toml`，也可通过 `HUB_CONFIG` 指定 TOML 文件。环境变量覆盖文件中的对应设置。

| 环境变量 | 用途 |
| --- | --- |
| `KOHAKU_HUB_BASE_URL` | 公开应用地址 |
| `KOHAKU_HUB_INTERNAL_BASE_URL` | API 自身读取文件使用的内部地址 |
| `KOHAKU_WEB_API_UPSTREAM` | Fastify 转发目标，Compose 使用 `http://hub-api:48888` |
| `KOHAKU_HUB_DB_BACKEND` / `KOHAKU_HUB_DATABASE_URL` | SQLite 或 PostgreSQL 配置 |
| `KOHAKU_HUB_S3_ENDPOINT` / `KOHAKU_HUB_S3_PUBLIC_ENDPOINT` | 后端与客户端访问的 S3 地址 |
| `KOHAKU_HUB_S3_ACCESS_KEY` / `KOHAKU_HUB_S3_SECRET_KEY` | S3 凭据 |
| `KOHAKU_HUB_S3_BUCKET` | 对象存储桶 |
| `KOHAKU_HUB_LAKEFS_ENDPOINT` | lakeFS 地址 |
| `KOHAKU_HUB_LAKEFS_ACCESS_KEY` / `KOHAKU_HUB_LAKEFS_SECRET_KEY` | lakeFS 凭据 |
| `KOHAKU_HUB_XET_ENDPOINT` | KohakuHub 访问 Shardline 的地址 |
| `KOHAKU_HUB_XET_PUBLIC_ENDPOINT` | SDK 和浏览器访问 Shardline 的地址，默认使用内部地址 |
| `KOHAKU_HUB_XET_SIGNING_KEY` | 与 Shardline 本地认证共享的签名密钥 |
| `KOHAKU_HUB_XET_DEFER_LFS_MIRROR` | 启用后由 Shardline 保存新提交的 Xet 文件，兼容下载和数据预览通过 Xet 读取，默认关闭 |
| `KOHAKU_HUB_XET_AUTO_MIGRATE_LFS` | 后台迁移模型和数据集已发布的 Git LFS 对象，默认关闭 |
| `KOHAKU_HUB_SESSION_SECRET` | 用户会话密钥 |
| `KOHAKU_HUB_ADMIN_SECRET_TOKEN` | 管理令牌 |
| `KOHAKU_HUB_DATABASE_KEY` | 外部访问令牌加密密钥 |
| `KOHAKU_HUB_INVITATION_ONLY` | 邀请注册模式 |
| `KOHAKU_HUB_DISABLE_DATASET_VIEWER` | 是否禁用数据集预览 |

完整配置见 [config-example.toml](config-example.toml)。

## Xet 与存储桶

同时配置 Xet 地址和签名密钥后，站点开放 `/buckets`，模型和数据集也会向支持 Xet 的客户端提供原生传输。部署 Shardline 时使用 Xet 协议、本地签名认证和持久化索引，签名密钥与 `SHARDLINE_TOKEN_SIGNING_KEY` 一致。Shardline 需要包含 SHA-256 反查返回 `X-Xet-Hash` 的 KohakuHub 兼容补丁，仓库提交用该接口核验上传对象。使用 HTTPS 的站点应提供可从浏览器访问的 HTTPS Xet 地址。

KohakuHub 管理存储桶名称、文件路径和访问权限，Shardline 保存分块数据，后端可使用 MinIO。存储桶的读写无需 lakeFS。模型和数据集继续由 lakeFS 管理版本，默认通过对象副本服务 Git LFS 和普通 HTTP 下载。启用 `defer_lfs_mirror` 后，新增原生 Xet 文件的兼容下载由 Shardline 提供。存储桶删除立即移除路径或桶元数据，底层分块空间由 Shardline 的回收流程管理。

启用 `defer_lfs_mirror` 前，请确认 Shardline 在仓库作用域内校验 SHA-256，并将其数据卷纳入备份。该开关只影响新提交，之前已按此模式提交的文件仍需要 Shardline 提供读取。

数据集概览页的「复制数据集」会把所选版本保存为目标仓库 `main` 的一次内容提交。可选择个人空间或有创建权限的组织。副本默认继承源可见性，有源读取权限的登录用户可以主动选择公开副本。CLI 入口为 `hf repos duplicate <源仓库> <目标仓库> --type dataset`，默认复制源 `main`。

Xet 文件通过 Shardline 登记目标仓库的存储引用并复用已有分块，传统 Git LFS 文件复用已有对象。部署时先升级支持 `/v1/hub/xet-copy-references` 的 Shardline，再升级 KohakuHub。可用 `poetry run python scripts/benchmark_dataset_copy.py <隔离实例目录> --output dataset-copy.jsonl` 复测三种复制路径。

设置 `KOHAKU_HUB_XET_AUTO_MIGRATE_LFS=true` 后，后台逐个校验并迁移已发布的 Git LFS 对象。普通文件继续按原有规则上传。迁移保留仓库版本和 S3 原件。运行 `poetry run kohaku-hub xet-migration-status` 可查看已映射、待迁移、重试及因源对象缺失或校验失败而阻塞的对象。

定向迁移已发布的模型权重时，在服务端准备 JSON 数组清单。每项填写 `repo`（如 `org/model`）、`path`（仓库内的 `.safetensors` 路径）、`sha256`（64 位小写十六进制）和 `size`（字节数）。先在与服务相同的环境中核对完整清单，再执行迁移。

```bash
poetry run kohaku-hub xet-migrate-weights weights.json
poetry run kohaku-hub xet-migrate-weights weights.json --apply
```

执行时按仓库和对象逐项核对，完整回读 Xet 内容并验证长度和 SHA-256 后才登记映射。已登记的对象会重新校验，失败项可重试。命令保留原始 LFS 对象和提交记录，清单外的对象继续由后台队列处理。大型文件需在临时目录预留单个最大文件的空间，且 Shardline 的分片限制应能容纳该文件。

使用有权限的 KohakuHub 令牌登录后，可以用官方 `hf` 客户端操作存储桶。

```bash
export HF_ENDPOINT=http://127.0.0.1:8080
poetry run hf buckets create my-name/artifacts --private
poetry run hf sync ./artifacts hf://buckets/my-name/artifacts
poetry run hf sync hf://buckets/my-name/artifacts ./downloaded
```

`scripts/migrate_dataset_xet.py backup` 下载数据集当前版本并保存 SHA-256 清单。备份使用 `--endpoint`、`--repo` 和 `--directory`，可通过 `HF_TOKEN` 或 `--token-file` 提供令牌。旧版 `migrate` 命令已停用，已发布的数据集对象由服务端后台队列迁移。

## 模型与数据集发现

发现页的筛选来自仓库 `main` 上的 README 元数据与文件。后台会分批补建旧仓库的索引，并在主分支内容发布后更新。需要立即补建或重试时，使用服务的同一套配置执行：

```bash
poetry run kohaku-hub reindex-discovery --batch-size 12
```

该命令报告本轮处理数和剩余任务数。参数量取自可核实的 Safetensors 主权重。行数来自 Parquet 文件尾，或限定读取量内的 CSV、TSV、JSONL。含多个配置的仓库只统计唯一的默认配置。索引待更新或规模未知时，仓库仍可按名称和其他已有元数据查找。

## 验证

```bash
poetry check --lock
pnpm --dir src/web run lint
pnpm --dir src/web run test:server
pnpm --dir src/web run build:release
poetry run pytest tests -q
pnpm --dir src/web exec playwright install chromium
```

启动本地前端后指定实际地址运行浏览器测试：

```bash
KOHAKU_WEB_TEST_URL=http://127.0.0.1:5173 pnpm --dir src/web run test:e2e
```

浏览器回归使用固定 API 数据验证页面和交互。后端测试使用临时 SQLite 检查认证与 API 路由。运行 `poetry run python scripts/verify_services.py --web` 可在隔离存储环境验证真实代理链路。

对运行中的实例执行只读并发测试：

```bash
poetry run python scripts/benchmark_web.py --url http://127.0.0.1:8080 --concurrency 16 --requests 1000 --seconds 60
```

基准记录首页、管理页、资源、健康检查、站点配置和未知 API 的状态码、吞吐量及延迟分位数。它不代表 Git/LFS、对象存储或 lakeFS 的性能。

比较传输性能时，分别为基线代码和 Xet 代码启动独立实例，存储服务使用新的 Docker 命名卷。Xet 实例使用包含兼容补丁的 Shardline 镜像或本地二进制。使用本地二进制时，Shardline 监听回环地址，压测按进程采样其内存。

```bash
poetry run python scripts/verify_services.py --source /path/to/baseline --start-only --no-cache
poetry run python scripts/verify_services.py --start-only --no-cache --xet-image shardline:kohakuhub
# 在 Shardline 工作树中执行 cargo build --release -p shardline --bin shardline 后
poetry run python scripts/verify_services.py --start-only --no-cache --xet-binary /path/to/shardline/target/release/shardline

poetry run python scripts/benchmark_xet.py --instance /tmp/path-to-baseline --output /tmp/lfs-results --mode lfs-sweep --mib 64
poetry run python scripts/benchmark_xet.py --instance /tmp/path-to-xet --output /tmp/xet-results --mode xet-sweep --mib 64
poetry run python scripts/benchmark_xet.py --instance /tmp/path-to-xet --output /tmp/xet-soak --mode soak
```

传输基准采集 1、4、8、16 个并发任务的吞吐、P95 延迟和失败数。持续压测默认以 8 个任务运行 8 小时，每 30 秒采集内存，停止负载后再记录空闲内存。用 KohakuHub 进程组 USS 和 Shardline 匿名 RSS 观察内存趋势。摘要中的增长标记用于排查持续增长，具体判读还要结合文件描述符、错误、负载和空闲阶段的内存。

## 许可证

核心项目采用 AGPL-3.0。数据集预览部分继续遵循 Kohaku Software License，移植后的前端声明保留在 `src/web/src/hub/components/DatasetViewer/LICENSE`。详见 [LICENSE](LICENSE) 与 [LICENSING.md](LICENSING.md)。

## 组织、版本与架构

组织目录和创建页使用普通页面滚动。组织详情工作区位于 `/organizations/{org}`，概览、仓库、成员、邀请、设置和存储共用顶栏，正文在工作区内滚动。

组织使用 Hugging Face 五档角色：`no_access`、`read`、`contributor`、`write`、`admin`。创建者成为管理员；不能移除或降级最后一名管理员。贡献者权限依据仓库的实际创建者判断。组织管理使用 `/org`，官方 SDK 的 overview、members、member role 使用 `/api/organizations`；两者共用权限策略。

提交先校验完整 NDJSON，在独立临时分支写入，再条件发布。过期 `parentCommit` 返回 412；普通文件 ETag 与 LFS 摘要按不可变版本计算。提交和清理账本在重启后继续恢复，管理端「运行与凭据」可查看状态或重试，也可执行：

```bash
poetry run kohaku-hub repair-storage
poetry run python scripts/generate_contracts.py
```

SQLite 旧角色及仓库归属迁移前会生成同目录 `*.pre-016-*.bak` / `*.pre-017-*.bak`，权限为 0600，并记录旧角色/归属；未知角色会阻止迁移。组织仓库归组织持有，创建者账号删除不会级联删除共享仓库。PostgreSQL 部署前保留正常的 `pg_dump` 备份。新增的仓库创建者字段为可空字段，无法证明历史创建者的记录不会授予贡献者写权。

架构入口见 [架构与修改入口](docs/architecture/README.md)，本轮结果见 [实施验收](docs/reviews/implementation-2026-11-15.md)。基础组织不含 Resource Groups、SSO/SCIM；Git push、PR 和启用 gated 访问目前明确返回 501。

## 真实存储回归

以下命令需要 Docker，会创建独立网络和本轮专用的 PostgreSQL、MinIO、LakeFS、Redis 容器。仅监听本机的随机高端口，不读取部署数据库，结束时删除本轮服务。

```bash
poetry run python scripts/verify_services.py
poetry run python scripts/verify_services.py --backend sqlite --no-cache
```

可用 `KOHAKU_TEST_MINIO_IMAGE` / `KOHAKU_TEST_LAKEFS_IMAGE` 指定已有镜像。`--keep` 保留私密配置和服务用于诊断；默认失败时回收服务并保留私密日志目录。脚本运行官方 SDK 的版本隔离、条件提交、失败写入、LFS/Unicode、分支操作和恢复回归；缓存开启时同时运行上游的真实 Redis 缓存测试。

默认 `poetry run pytest` 运行 `tests/`；真实存储用例未显式配置隔离服务时跳过。上游 `test/` 中旧角色和旧前端源码断言仍是历史参考，不作为当前 React 的验收入口。CI 检查 Python 3.10–3.12、SQLite/PostgreSQL、SDK 1.33/2.2 的选定组合、生成类型及独立存储栈。
