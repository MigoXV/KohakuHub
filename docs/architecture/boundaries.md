# 协议、前端、夹具及运行边界

Poetry 管理 Python 依赖与执行入口。KohakuHub 的 Typer 入口位于 `src/kohakuhub/commands/app.py`，负责适配参数、日志和输出。Poetry 将 `kohaku-hub` 注册为 `kohakuhub.commands.app:app`。

KohakuHub 的 HTTP 接口集中在 `src/kohakuhub/api/`，由 `api/router.py:create_router` 注册；账户和数据集预览路由也在此处，认证策略、解析和限流实现保留各自领域归属。当前 HF 固定协议不加 `v1`；未来同时维护第二版不兼容协议时再建立版本边界。`main.py` 负责 ASGI 组装、资源生命周期和前端托管。

`src/web/server` 负责托管 React 构建产物和同源协议转发。FastAPI 负责认证、权限、仓库与存储，并在 lifespan 关闭数据库、缓存及存储连接。Web 和 API 通过 HTTP 协议连接，各自构建和发布。浏览器、SDK 与 Git 可以通过同一个公开地址访问。

后端公开 schema 是本服务前端类型的权威；HF Mock 是独立协议消费者，不能导入被测服务的业务实现或权限规则。所有 SDK 子进程显式设置 endpoint、身份、缓存与超时，不继承宿主 HF 登录。

前端按领域组织请求、页面模型与展示，shared 只承载通用控件、主题和导航。保留 React/MobX 和双入口，移植上游新增功能，移除旧 Vue 的运行和构建依赖。长表格、证据与正文在内容区滚动；组织工作空间与夹具的顶栏在所有状态保持稳定。

夹具统一单服务运行，旧双服务报告只在读取边界适配。用例模块负责场景和断言，协调器负责执行，账本负责资源归属与恢复。凭据仅用于请求；公开证据不含 Token、邀请秘密或签名查询串。清理失败不等于成功完成。

SQLite/PostgreSQL、L2 cache 开关、SDK 版本矩阵和真实 MinIO/LakeFS 场景分别验证。基础组织包括五档角色与组织仓库，不把企业、推理或付费功能列入本轮实现承诺。
