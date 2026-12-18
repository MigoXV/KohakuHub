# Figma 界面同步验证记录

## 2026-12-18 · 仓库元数据与 SQL 工作台

[主稿交互状态](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=666-8622)覆盖浅深主题、页头展开与收起、边栏默认宽度与调宽、手机抽屉和字段行内统计。[通用边栏](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=663-4849)位于 Mina UI 组件区。同步前版本为 `2434205065801850318`，同步后为 `2434202247741396900`。

- 49888 使用 Web 提交 `36f5f8b`，Mina UI 对应 `a3120d6`。已验证冻结依赖安装、发布构建及 Docker 镜像构建。Mina UI 展厅通过 123 项，跳过 1 项。Web 单元测试通过 8 项，服务端测试通过 4 项。发布构建浏览器回归通过 107 项，跳过 12 项需要隔离环境的测试。
- 公开模型的元数据读出 235.15K 参数和 BF16。公开图像数据集默认显示标签的抽样类别分布。登录后在私有数据集核对 11 个字段、按名称过滤、窄屏行内统计和只读 SQL。设计稿使用示例数据。
- 1440 × 900 下，表格可视区由 898 × 513 增至 1242 × 667。实测从其他页签进入时，仓库页头同时改变高度、位移和透明度。直接打开工作台时页头高度为零。边栏从 360px 拖至 470px，双击恢复默认宽度。900px 视口下表格保留 520px。320px 和 390px 下抽屉关闭后恢复表格视图。
- Figma 路由清单将模型元数据指向独立的模型属性画板。原量化专题保留。审阅总览与仓库页的 SQL 示例均已更新。

## 2026-12-18 · Mina UI 0.4 和 Mina Charts 0.3 预览版

[主稿组件区](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=603-3803)保留可编辑组件、变更前版本 `2434198722116918164` 和同步后版本 `2434210991767993414`。对应 Web 构建为 `17de62b`，Charts 源码为 `a798c8c`。

- [文件浏览器](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=11-10250)桌面行高 44px，手机 64px。[提交关系图](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=11-14491)行高 36px，宽度低于 900px 时切换为[两行历史](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=646-3310)。模型、数据集和应用空间覆盖 320 至 1440px 的八种宽度。
- 在 49888 的 `ulang/mnist-mlp-bf16` 和 `ulang/mnist` 复核文件、Xet、父提交与后退。默认提交列表不增加父编号，按需请求保留分页关系。差异测试覆盖文件切换、折叠、分段行号和按原版本返回。
- [后台趋势](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=590-8332)在运行实例切换提交、仓库、用户和 7、30、90 天周期。检查 390px 下文档宽度。工作台的[统计表头](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=488-4478)与 Markdown 的[受限图形](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=654-4871)保留原始数据和源码入口。
- Docker 镜像内的发布文件通过 106 项浏览器测试。另有 12 项依赖隔离账号、专用服务或写入场景，未在运行实例执行。前端单元测试 8 项、Web 服务与 Nginx 测试 4 项、提交接口测试 12 项通过。类型检查通过，ESLint 仅报告 `tar-thumbnail.js` 中原有的未使用禁用指令。
- Charts 单元测试 16 项、展厅浏览器测试 79 项通过，手机端跳过鼠标悬停用例。归档与前端依赖逐字节一致。

## 2026-12-18 · 仓库工作条与紧凑列表

[模型文件](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=11-10562)、[手机文件](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=647-11304)、[数据集文件](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=299-4330)、[提交记录](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=11-14491)和[手机提交记录](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=646-3310)复用局部工作条与紧凑行。保留原有画板链接，新增模型手机文件、模型和数据集手机提交记录的明暗两组示例。

- 1440、1280、1024、900、899、768、390、320 像素下检查列表与文档的滚动范围。模型、数据集、应用空间均覆盖搜索、目录、加载下一页、页签切换和位置恢复。900 像素高的桌面首屏在记录充足时至少完整显示 10 条提交。
- 当前版本的 Xet 标记与具体文件分别验证。仓库开启 Xet、当前版本仅有传统 LFS 文件时，页签不显示标记。
- [组织仓库](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=10-8523)和[全局搜索](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=592-14449)复核仓库链接、下载次数、键盘移动、输入焦点和回车打开。保留有简介的组织目录、发现页卡片及原有紧凑的对象表格。
- 发布构建完整复测通过 105 项，另有 12 项需要专用服务或账号。单元测试 8 项、服务端测试 4 项通过。类型检查通过，ESLint 保留一条原有的未使用禁用指令警告。

## 2026-12-18 · Mina UI 0.3.0

公开页保留直达导航，后台采用分组顶栏。主稿共用组件区提供[白垣](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=630-4638)和[苍渊](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=630-4816)示例。原画板节点不变，路由映射补充了 8 张展开态画板。

- 后台总览展示[资源](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=633-15650)、[系统](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=633-16416)、[手机主菜单](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=633-15849)与[手机子菜单](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=633-16616)。十个入口共用同一组路由。测试覆盖悬停、键盘、返回、焦点恢复及切换时保留内存登录状态。
- 复核[提交历史](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=11-14775)、[组织仓库](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=10-8523)、[全局搜索](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=597-3235)、[仓库详情](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=592-5566)及[行详情](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=579-16980)。窄屏检查搜索结果独立滚动与预览按需加载。
- 发布构建通过 102 项 Playwright 测试。另有 12 项依赖隔离账号、Shardline 或专用服务配置，未在运行中的实例上执行。单元测试通过 8 项，含 Nginx 的服务端测试通过 4 项。类型检查通过，ESLint 保留 tar-thumbnail.js 的一条已有警告。

## 2026-12-14 · 横向导航与 Mina UI 0.2.0-alpha.2

公开页与管理后台使用同一版组件库。Mina UI 的构建和类型检查通过，组件展厅浏览器测试通过 81 项，跳过 1 项仅适用于桌面的目录检查。该版本发布到 npm 后，已逐字节核对发布包与原仓库安装包，两者完全一致。项目现通过 pnpm 锁定 npm 版本。

- [共用组件](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=603-3803)提供 TabItem、Tabs、TabNav 和 ViewSwitcher。14 个页面中共核对 207 组横向导航，检查文字样式、颜色变量、间距、选中项数量和指示线宽度。另抽查[仓库文件列表](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=11-10562)、[运行与凭据](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=590-10454)和仓库详情弹窗的渲染效果。
- 在 `src/web` 执行 `pnpm run lint`、`pnpm test`、`pnpm run test:server`、`pnpm run build:release`。8 项单元测试通过。服务端通过 3 项，未指定 Nginx 可执行文件，跳过 1 项。ESLint 保留 tar-thumbnail.js 已有的无效禁用注释警告。
- 对发布构建执行 Playwright 回归，通过 101 项，跳过 12 项需要独立环境的联调用例。覆盖路由历史、权限、分支、Xet 徽标、工作台、键盘焦点及选中线。Docker 镜像构建通过，构建和运行阶段均使用冻结锁文件安装依赖。
- 49888 实例的仓库文件页在 1440、1024、390、320px 和两套主题下均显示 28×1px 的「文件」指示线。实测后台首尾页签可见，390px 下数据工作台可切换 SQL 查询，页面无横向溢出。

## 2026-12-14 · Mina UI 0.2.0-alpha.1

公开页和管理后台使用同一版本的 `@eacsu/mina-ui`。接入边界和保留控件见[前端维护说明](../../src/web/README.md#优先使用-mina-ui)。[主稿共用组件区](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=603-3803) 提供浅色与深色实例，沿用主稿的语义变量。

- 核对过[模型发现页](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=6-3530)、[深色发现页](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=6-3751)、[登录](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=6-5267)和[用户管理](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=12-25628)截图，并抽查卡片边框、头像、输入框和抽屉内控件的主组件引用。复杂业务画板保留原文本和图标，底层复用控件实例。原画板链接保持有效。
- 在 `src/web` 中执行 `pnpm run lint`、`pnpm test`、`pnpm run test:server`、`pnpm run build:release`。组件与状态测试通过 7 项。服务端测试通过 3 项，未指定 Nginx 可执行文件，跳过 1 项。ESLint 保留已有的 `tar-thumbnail.js` 未使用禁用注释警告。
- 用独立端口启动发布目录中的 Fastify，将 `KOHAKU_WEB_TEST_URL` 指向该服务并运行 `pnpm exec playwright test --workers=5 --timeout 55000`。通过 98 项，跳过 12 项需要隔离服务、账户或存储的联调用例。测试覆盖菜单与连续弹窗的焦点、筛选、图表、主题、复制、输入校验和取消请求。
- 49888 只读复核覆盖模型、数据集、合集、后台登录、活动切换、搜索、创建用户弹窗和移动菜单。1440px 下资源目录为三列，390px 下数据集为单列。11 个数据集的名称区均为 48px，悬停只改变边框。顶栏没有贯穿页面的下边线。
- 对象存储使用内网证书。未信任该证书的 Chromium 在发布前后打开 `metrics.json` 都返回 `ERR_CERT_AUTHORITY_INVALID`。测试浏览器单独忽略证书错误时可读取该文件。线上证书校验保持开启。

## 2026-12-14 · 管理后台和全站顶栏

[设计主稿](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=1-15) 中，14 至 19A 页包含登录、十个后台入口和关键弹窗。审阅总览中的六张后台画板同步保留。[路由映射](../../src/web/e2e/figma-routes.json) 覆盖 74 张桌面画板和 46 张手机画板，保留原有的 52 个后台节点编号。主稿使用示例数据。

- 在 `src/web` 运行 `pnpm run build:release`，以 `node dist-server/main.js` 启动生产构建。测试时让 `KOHAKU_WEB_TEST_URL` 指向该服务。直接用 Vite preview 访问后台深链接会收到公开页入口。
- 浏览器测试覆盖访客和登录后的顶栏、全部九种趋势组合、超额提醒、异步请求顺序、长邮箱、提交分页、运维确认、全局搜索键盘跳转、存储操作及数据库导出。写操作使用测试响应。
- 发布后使用真实只读接口复核登录、顶栏导航、搜索和各页数据。检查白垣与苍渊两种主题，宽度为 320、390、768、1099、1100、1280、1440、1620 和 1920px。确认顶栏底线和后台主要分区的通长分隔线均已移除。

## 2026-12-12 · Astra 前端改版

参照 [Astra 副本](https://www.figma.com/design/2MOYllIFr27jnZW8l2OvUJ/?node-id=2008-176) 实现公开页和仓库工作区。保留原有路由和权限判断，未修改设计文件或后端。运行步骤见[前端说明](../../src/web/README.md#figma-对照截图)。

| 区域 | 交互与数据检查 |
| --- | --- |
| 资源目录与个人页 | 五类目录的创建入口对齐。模型和数据集可按元数据筛选、排序、翻页。个人仓库列表不把存储字节数当成参数量或行数。 |
| 仓库概览 | 模型、数据集与应用空间共用页头、页签、版本和活动区。摘要按版本读取，缺少简介、音频波形或时长时省略对应信息。 |
| 样本和元数据 | 图像预览、音频播放、列统计、子集与划分切换、行数和只读 SQL 结果。切换版本保留各自的浏览状态。 |
| 文件与提交 | 目录链接、文件预览、提交编号复制、分段差异行号、按原版本返回提交记录。重置按钮按写权限显示，确认弹窗测试仅执行取消。 |
| 仓库操作 | 克隆与下载、按当前版本复制数据集、设置分区及窄屏导航。 |

[画板与路由映射](../../src/web/e2e/astra-routes.json) 包含 14 个桌面状态和 4 个手机状态，两个主题共 36 张 Chromium 截图。使用本地 Vite 和[合成样本](../../src/web/e2e/design-fixtures.ts)，截图中的编号缩略图、仓库信息和查询返回值仅用于复现界面。检查画板映射、路由、顶栏、页面错误及横向溢出，不做像素相等断言。桌面状态在两套主题下分别检查 320、360、390、768、900、1024、1099、1100、1280、1440、1920 像素宽度。目录测试还校验 767 与 768 像素边界的顶栏、标题和页脚对齐。

| 本轮命令 | 结果 |
| --- | --- |
| `pnpm run lint` | ESLint 和两套 TypeScript 检查通过。`tar-thumbnail.js` 保留一条既有的无效禁用指令警告。 |
| `pnpm run test` | 2 项通过。 |
| `pnpm run test:server` | 3 项通过。未配置 `KOHAKU_TEST_NGINX`，跳过 1 项。 |
| `pnpm run build:release` | 前端与 Web 服务构建通过。 |
| `pnpm run test:e2e --workers=4` | 85 项通过。未连接隔离后端，跳过 12 项依赖真实认证、组织、对象存储或运维服务的用例。 |
| `node scripts/compare-ui.mjs --astra` | 36 个状态的画板编号及路由一一对应，检查未发现页面错误或横向溢出。 |

## 早期全站验证记录

本轮以 KohakuHub 总览页为视觉依据，功能画板补充校验、弹窗和仓库详情状态。白垣与苍渊共用顶栏和控件，页面使用现有路由、权限和接口。 [Figma 总览](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn?node-id=38-2) · [视觉规范](../../DESIGN.md)

## 改版与截图

- 共享顶栏、主题与控件覆盖公共页和后台。仓库文件、编辑器、数据集 SQL、提交差异与管理表格使用同一套语义色和滚动规则。
- 认证、上传、令牌、组织成员和后台仓库使用各自的页面布局。实际产品保留组织导航和角色选择、令牌完成操作、后台「运行与凭据」入口，以及仓库详情中的链接和存储数据。后台令牌登录沿用独立表单，底色遵循统一双主题。
- 从 FastAPI 托管的生产构建获取 146 张白垣和苍渊浏览器截图。视口为 1440×900、390×844、360×640、320×640、768×900、1099×720、1920×1080。捕获记录中页面横向溢出和运行错误均为 0，144 张有顶栏的截图所测高度均为 64px，顶栏与页面底色一致。
- 逐张并排核对了 52 张有直接画板参照的截图，覆盖首页、桌面与移动模型发现、登录注册及校验、上传、令牌、组织成员及邀请、仓库设置、数据集 SQL、提交差异、后台登录、总览、用户及创建弹窗、仓库列表及五种详情。复核后补齐深色数据集文件选中态和后台用户表尾计数，审阅者对这两项复判为 `ship`。
- 截图索引位于本地 `.impeccable/review/kohaku-paper-final/index.html`。原始浏览器图片、左侧 Figma 与右侧浏览器的对照图、`capture-report.json` 位于同目录。生产构建截图使用 `e2e/design-fixtures.ts` 提供的合成 API 响应及固定时间，令牌成功态使用测试字符串。目录另含 8 张直接从隔离服务截取的组织成员页面。

## 检查结果

| 检查 | 结果 |
| --- | --- |
| `pnpm run lint` | ESLint 与 TypeScript 通过，保留 `tar-thumbnail.js:650` 原有的未使用禁用指令警告 |
| `pnpm run test` | 2 项通过 |
| `pnpm run build` | 公开端与管理端生产构建通过，同源页面和 API 的路由检查通过 |
| Playwright 夹具回归 | 48 项通过，11 项真实环境用例按条件跳过 |
| Playwright 隔离后端回归 | 单独运行上述 11 项，全部通过 |
| `poetry run pytest tests -q` | 55 项通过，7 项存储用例按条件跳过 |
| `poetry run python scripts/verify_services.py --backend sqlite --no-cache` | 单独运行存储与恢复用例，7 项通过 |

浏览器夹具验证了登录和注册字段校验、移动菜单与主题持久化、复制失败提示、长成员名与空列表、受限角色、搜索与重置、单条与列表级所有者缺失，以及数据库查询与导出请求。数据集截图流程以 Enter 选中文件并运行 SQL。Impeccable 检查标出的旧管理邀请码字体已改用项目等宽字体。首帧白垣底色沿用 Figma 指定的 `#F8F7F2`。

隔离 FastAPI、SQLite、S3 和 lakeFS 上完成了以下流程。

| 流程 | 实际验证 |
| --- | --- |
| 登录 | 注册临时账号，使用 Enter 登录，刷新账户页后检查会话 |
| API 令牌 | 创建、显示并复制实际响应的令牌，与剪贴板比对，完成后清除展示并撤销 |
| 上传 | 用原生文件选择器添加两个文件，拖入第三个文件，提交后通过仓库树确认三个路径 |
| 组织成员 | 添加已有用户、修改角色、移除成员、保护最后一名管理员、创建及撤销可重复邀请链接，在两套主题与四种视口检查工作区滚动 |
| 后台仓库 | 使用类型和命名空间筛选，打开概览、文件、提交、存储、操作页签，验证嵌套确认框及详情可依次用 Escape 关闭 |
| 后台运维 | 查看当前隔离服务状态 |

邀请验收使用链接流程，外部邮件投递未接入隔离环境。仓库删除验收到打开确认与取消，清除历史与全量重算保留为人工管理操作。

## 复现

在根目录构建生产前端并准备隔离服务。

```bash
pnpm --dir src/web install --frozen-lockfile
pnpm --dir src/web run build
HUB_CONFIG=/dev/null poetry run python scripts/verify_services.py --backend sqlite --no-cache --keep
```

在 `src/web` 目录运行截图与浏览器回归。将环境变量中的地址和文件路径替换为隔离服务实际值。若外层工具结束了隔离进程，可使用生成的服务配置启动同一个隔离 FastAPI 实例。

```bash
pnpm exec playwright install chromium
KOHAKU_WEB_TEST_URL=http://127.0.0.1:5173 pnpm run test:e2e
KOHAKU_WEB_TEST_URL=http://127.0.0.1:46227 \
  KOHAKU_VISUAL_OUTPUT=../../.impeccable/review/kohaku-paper-final \
  node scripts/compare-ui.mjs
KOHAKU_WEB_TEST_URL=http://127.0.0.1:46227 \
  KOHAKU_WEB_LIVE=1 \
  HF_VERIFY_ACTORS=/tmp/khub-verify-example/actors.json \
  HF_VERIFY_SERVER_ENV=/tmp/khub-verify-example/server-env.json \
  pnpm exec playwright test e2e/live-auth.spec.ts e2e/organizations-live.spec.ts e2e/operations-live.spec.ts
```

`e2e/figma-routes.json` 提供画板、路由和状态映射。截图、临时 Figma 导出及隔离服务凭据均保存在 Git 工作树之外或被忽略的本地目录。
