# HTTP 接口边界

本目录负责认证依赖、参数校验、协议适配和响应序列化。实际路由以运行服务的 `/openapi.json`、`/api/docs` 为准；不要维护第二份手写字段清单。

`router.py` 的 `create_router()` 是所有接口的注册入口，`main.py` 只负责挂载与应用组装。当前沿用 HF 固定路径，不增加 `v1` 目录或 URL 前缀；将来需要并行维护不兼容协议时再引入版本边界。

| 入口 | 所有者 |
| --- | --- |
| `auth/router.py` | 账户、会话与访问令牌 HTTP 接口；认证依赖及权限策略仍在 `kohakuhub/auth/` |
| `public.py`、`meta.py` | HF 根路径下载、API 信息和进程健康检查 |
| `datasetviewer/router.py` | 可选预览接口；解析与限流复用 `kohakuhub/datasetviewer/`，许可证沿用该模块 |
| `org/router.py` | `/org` 与 HF 组织接口，共用 `application/organizations.py` |
| `commit/routers/operations.py` | HF NDJSON 适配，流程属于 `application/commits.py` |
| `repo/routers`、`files.py` | 仓库信息、树、路径和 resolve；版本元数据属于 `infrastructure/versions.py` |
| `quota/router.py` | 配额协议；计算属于 `application/storage_accounting.py` |
| `invitation/router.py` | 原有邀请事务脚本，复用统一角色和事务锁 |
| `git`、`xet` | 各自协议适配；未实现功能明确拒绝 |
| `fallback` | 外部来源绑定与回退；缓存不拥有本地权限与版本事实 |
| `admin` | 管理接口、依赖健康、凭据与恢复状态 |
| `errors.py` | HF 顶层错误文本适配；保留原有认证/管理错误契约 |

角色规则只在 `domain/identity.py` 定义。当前 `File` 行不是历史版本事实；读取版本必须先解析不可变提交，再使用版本适配器。提交失败不能把临时写入暴露到目标分支。

新调用方需要复用业务流程时，把流程收敛到所属应用服务；不要从应用层反向导入 HTTP 路由。仍存在的原有事务脚本按明确生命周期逐步收敛，不为目录形式重写全部接口。

详细边界和验证方法见 [架构入口](../../../docs/architecture/README.md)。
