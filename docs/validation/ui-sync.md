# Figma 界面同步验证记录

## 范围与依据

本次将 [KohakuHub Figma 设计稿](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn) 同步到 `src/web` 的现有公开与管理界面，覆盖苍渊、白垣两套主题。总览页（`38:2`）优先于重复功能画板，功能页补足缺失状态，归档与备份排除在外。

工作保留原有路由、真实业务接口、动态 README 与元数据，以及现有管理动作。后端实现未纳入本次修改。持久产品约束见 [PRODUCT.md](../../PRODUCT.md)，视觉 Token 与组件约束见 [DESIGN.md](../../DESIGN.md)。

## 自动化检查

截至本记录整理时，已完成的检查为：

| 检查 | 已记录结果 | 证明范围 |
| --- | --- | --- |
| `pnpm run lint` | 通过 | ESLint 与 TypeScript 静态检查 |
| `pnpm run build` | 通过 | 用户端、管理端生产构建 |
| `pnpm run test` | 2 项通过 | 现有单元测试 |
| `pnpm run test:e2e` | 44 项通过，1 项条件跳过 | 使用拦截数据的浏览器页面与交互回归 |
| `node scripts/compare-ui.mjs` | 修正后的最终轮 78 条捕获记录，零页面溢出与运行错误 | 指定路由、状态和宽度的截图、页面溢出与运行错误检查 |

常规浏览器测试使用 `e2e/fixtures.ts`，业务 API、组织与文件解析请求由测试拦截。`e2e/design-fixtures.ts` 提供截图专用合成内容与固定时间，未被生产入口引用。截图中的仓库名称、数量、账户及存储数据不代表生产实例。

`e2e/ui-states.spec.ts` 覆盖文件与元数据标签、元数据直达链接、来源创建的 POST 与编辑的 PUT、数据库选择与 SQL 模板和查询及导出、S3 对象选择与取消和确认删除时的键值、创建用户的验证复选框，以及两条组织设置相关路由的成员邀请弹窗。这些检查验证前端保留的请求方式和界面行为，不证明真实服务完成相同操作。

条件测试 `e2e/live-auth.spec.ts` 因未设置 `KOHAKU_WEB_LIVE=1` 而跳过，真实后端集成未在本次浏览器验证中执行。该测试会注册临时账户，运行时须使用带一次性数据库的隔离 FastAPI 实例。

## 截图与视觉审阅

截图脚本为 `src/web/scripts/compare-ui.mjs`，采用已验证环境 Node.js（24.18）原生 TypeScript 导入、固定时间、字体就绪、关闭截图动画与页面顶部定位。脚本要求前端服务已运行，不负责启动服务。

修正后的最终一轮在两套主题下记录（78条）捕获，宽度包括桌面（1440px）、移动（390px）以及发现页补充检查（320px、768px）。覆盖首页、发现列表、仓库及文件和元数据、上传、设置、账户令牌、用户和组织、文档、认证，以及管理列表、搜索和部分弹窗。每次捕获均为完整页面截图，页面实际高度可以超过视口高度。

`capture-report.json` 记录路由、标题、视口、背景、字体和溢出状态；最终轮记录未报告页面溢出或运行时错误，静态检查与构建亦已在修正后重新通过。局部表格与代码区域允许自身横向滚动。没有页面溢出不等于所有屏外控件、键盘行为或交互状态都已完成验证。

`e2e/figma-routes.json` 将（222个）Figma 画板对应到路由或状态，这是追踪清单，不是（222个）逐一验证的屏幕。视觉审阅在完整尺寸打开（24张）代表性截图，并补充打开登录、账户移动页、仓库移动页、窄屏发现页、来源弹窗及管理登录等选定截图；其他捕获通过双主题联系表抽样检查。未宣称审阅了每个映射状态或每张截图的全部细节。

初次完成审阅的结论为 `fix`，列出移动模型发现页的字号、密度与内部列宽，账户和仓库设置页的标签宽度，以及持久文档三项修正。修正后的同路径捕获已重新完成；审阅者已将三项均评为已解决，最终结论为 `ship`。检查包括移动宽度（390px、320px）、API 与 LFS 标签位置，以及产品记录、视觉规范和机器可读扩展；在受影响的证据中未观察到修正引入的回归。该复核只评分所列修正，不等于重新审阅全部画板与状态，也不证明真实后端集成通过。本地复核记录为 `.impeccable/review/finish-verdict.md`。

检测器已在变化的界面目标上运行一次。唯一字体提示涉及 `theme.css` 的 Roboto Mono，该字体为已确认的品牌要求，予以保留；未运行第二次检测器。

## 复现方式

在 `src/web` 目录安装依赖和浏览器，并单独启动开发服务：

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm run dev
```

在另一个终端的同一目录执行：

```bash
pnpm run lint
pnpm run test
pnpm run build
KOHAKU_WEB_TEST_URL=http://127.0.0.1:5173 pnpm run test:e2e
node scripts/compare-ui.mjs
```

`KOHAKU_WEB_TEST_URL` 可覆盖测试与截图地址。`KOHAKU_VISUAL_OUTPUT` 可覆盖截图输出目录；默认目录为根目录 `.impeccable/review`，其中包含完整截图与 `capture-report.json`。原始 Figma 对照导出使用本地临时目录 `/tmp/kohaku-figma-reference`。

截图、日志、追踪和临时导出仅是本地验证材料，不提交为应用资源。本文、`DESIGN.md` 与 `.impeccable/design.json` 保存可复现的来源和实际验证边界；后续重新运行时应依据新结果更新，不能直接沿用本轮数量或结论。
