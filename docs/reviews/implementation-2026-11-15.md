# 上游合入、组织与架构实施验收

本轮在 `feature/upstream-architecture-orgs` 实施。上游 `2facb54` 已通过真实合并提交 `26af89b` 合入，保留 Poetry、React/Vite 与 FastAPI 同源托管。HF Mock 在独立的 `feature/organization-compatibility` 分支实施，不与被测服务共享业务规则。

## 已落地的边界

| 领域 | 实现与行为 |
| --- | --- |
| 身份组织 | `domain/identity.py` 定义五档角色；组织服务负责创建、成员变更、最后管理员保护、退出、空组织删除。只读列表和配额也遵循 `no_access` 策略。 |
| 组织工作空间 | 一个 React 功能模块与固定顶栏，覆盖概览、模型、数据集、空间、成员、邀请、资料/头像、存储。生成类型来自 OpenAPI，管理能力由后端返回。 |
| 提交与版本 | 完整校验 NDJSON，临时分支隔离，父版本条件发布，版本摘要缓存和当前 main 投影分离。普通文件、LFS、历史 SHA 与标签分别读取实际版本。 |
| 恢复与清理 | 发布操作持有跨进程租约，恢复任务不会接管活跃请求。已发布但投影失败可重建；未知发布结果保留待核实。仓库清理账本独立于仓库 FK，跟踪异步 LakeFS 删除和对象清理。 |
| 协议 | 过期父版本返回 412；HF 错误文本位于顶层 `error`；PR、Git push、开启 gated 和非空 Resource Groups 明确返回 501。 |
| 应用组装 | `create_app()` + lifespan，导入不再建表，按进程管理存储、缓存及恢复任务。配置与 Peewee 对象仍按进程装配。 |
| 管理 | React 增加依赖健康、L2 缓存、会话/Token/SSH 撤销、提交与清理状态和重试。 |
| 夹具 | 单 endpoint 配置与执行；仓库场景、组织场景、断言、资源生命周期分离。旧双端报告只读取和恢复，不发起双端运行。 |

SQLite 旧角色和仓库归属迁移前生成 0600 备份；旧值记录在迁移账本。迁移未知角色会停止，不自动扩大权限。PostgreSQL 使用部署侧正常备份，新增可空创建者字段可幂等补齐。017 迁移将组织仓库 owner 校正为组织、保留真实创建者并同步文件/提交的 owner；删除创建者的回归确认共享仓库仍存在。

## 实测证据

测试使用本轮专用账号、数据库、MinIO/LakeFS 和 Redis；没有使用部署数据库做破坏性验证。测试用户 Token、存储凭据和邀请句柄不进入本目录。

| 验证 | 结果与边界 |
| --- | --- |
| 常规后端 | SQLite、PostgreSQL 各通过 55 项。真实存储用例在普通测试入口显式跳过，另行运行。 |
| 真实存储 | 验证共享 SDK 缓存、目标版本去重、无效/失败的第二操作、并发 parentCommit、LFS/Unicode、标签、故障投影恢复。普通文件及 LFS 的合并→重置→回退闭环也通过，共 7 项。 |
| 上游缓存 | 独立 Redis 上 60 项通过，覆盖原子计数、失效、generation、singleflight、启动清理与降级。 |
| SDK | 夹具使用 1.33.0；后端真实存储回归使用 2.2.0，显式禁用 Xet 以验证 LFS。不是 Xet 上传能力认证。 |
| 完整夹具 | [本地 26 项](implementation-2026-11-15/evidence/local-full-fixture.json) 全部通过，8 个仓库/组织/邀请/角色恢复资源确认清理。 |
| 官方 eacsu | [只读验证](implementation-2026-11-15/evidence/official-eacsu-readonly.json)：概览和成员通过；生命周期与角色变更为待判定，本轮没有修改官方组织或成员。 |
| 浏览器 | 组织工作空间 8 项：浅/暗主题 × 1440、1280、390、360px，无全局滚动；另有管理运维入口 1 项。夹具完整运行/恢复、紧凑布局、旧报告 3 项通过。 |
| 工程 | 两个项目 lint/build 通过；后端架构依赖检查和 SQLite 旧库幂等迁移通过，夹具完整测试含浏览器共 39 项通过；前端生成类型与契约同步。CI 配置已更新，本地结果不代表远端 CI 已运行。 |

真实用例发现并修复了两个额外问题：错误文本仍包在 FastAPI `detail` 内；重置普通文件时试图复用不可作为签名使用的 LakeFS 内部地址。前者在 HTTP 适配层修复，后者改走普通对象复制；夹具没有降低错误文本或写后内容断言。

## 复现

构建前端并安装 Poetry 依赖后：

```bash
poetry run pytest
poetry run python scripts/verify_services.py
poetry run python scripts/verify_services.py --backend sqlite --no-cache
```

真实测试脚本仅使用本轮独立容器、网络和本机随机高端口。失败时清理容器并保留私密日志；`--keep` 可显式保留服务。现有隔离环境也可通过 `HF_VERIFY_ENDPOINT`、`HF_VERIFY_ACTORS`、`HF_VERIFY_SERVER_ENV` 运行 `tests/test_storage_http.py` / `test_storage_recovery.py`。

浏览器实测需要隔离服务的账号文件与服务配置：

```bash
KOHAKU_WEB_TEST_URL=http://127.0.0.1:48888 \
HF_VERIFY_ACTORS=/private/actors.json \
HF_VERIFY_SERVER_ENV=/private/server-env.json \
pnpm --dir src/web exec playwright test e2e/organizations-live.spec.ts e2e/operations-live.spec.ts
```

## 保留的限制

官方成员变更仍需独立测试成员及其 Token、可读取的完整 Resource Groups 快照和符合条件的订阅。夹具已经实现预检、变更与恢复，但本轮未实跑这一项，不能写成已通过。

Git push、PR、gated、企业组织能力仍未实现。HTTP 提交别名不是 Git commit 对象 SHA；已有 Git 只读桥的对象身份、数据集标准 Git 路径、仓库重命名和按版本数量的 LFS 回收仍需后续独立工作。旧 Vue 源码断言未作为当前 React 的验收入口。

架构的完整所有者、修改路径与有意保留债务见 [架构入口](../architecture/README.md)。本轮没有把目录重命名等同于全量架构替换。

机器可读结果见 [summary.json](implementation-2026-11-15/evidence/summary.json)。实际浅/暗桌面与移动截图保存在同目录 `org-*.png`。

## 当前运行入口

本轮隔离实例已启动：Hub 为 `http://192.168.0.223:48888`，HF Mock 为 `http://192.168.0.223:17860`，均监听 `0.0.0.0`。对象下载使用同机高端口的公开 S3 地址。通过公开 IP 的小文件上传、下载和物理清理验证见 [地址冒烟记录](implementation-2026-11-15/evidence/public-address-smoke.json)。部署数据库没有被替换；这些地址当前使用本轮隔离数据库与存储。

代码提交：后端 `befa178`，组织/运维界面 `fffaf49`；夹具独立仓库提交 `fbef1c5`。当前分支分别为 `feature/upstream-architecture-orgs` 与 `feature/organization-compatibility`。
