# KohakuHub 前端

React 19 与 TypeScript 前端，用户界面和管理界面位于 `src/hub`、`src/admin`，由 Vite 双入口构建。站点沿用[苍渊·白垣双主题](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn)。公开页导航、资源目录和仓库工作区参照 [Astra 副本](https://www.figma.com/design/2MOYllIFr27jnZW8l2OvUJ/?node-id=2008-176)，沿用已有业务接口、路由与权限。

产品边界见 [PRODUCT.md](../../PRODUCT.md)，视觉规范见 [DESIGN.md](../../DESIGN.md)，验证范围见 [界面同步验证记录](../../docs/validation/ui-sync.md)。

## 安装与运行

本次已在 Node.js 24 和 pnpm 10 环境验证，依赖版本由 `pnpm-lock.yaml` 锁定。以下命令在 `src/web` 目录执行；对照截图脚本另依赖 Node.js 24 的原生 TypeScript 导入。

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

开发地址默认是 `http://127.0.0.1:5173`，业务请求代理到 `http://127.0.0.1:48888`。需要真实数据时，先按 [项目运行说明](../../README.md) 配置并启动 FastAPI。测试夹具由测试程序拦截请求提供，不是开发或生产模式的数据回退。

## 构建与检查

```bash
pnpm run lint
pnpm run test
pnpm run test:server
pnpm run build:release
pnpm run start
```

`lint` 同时运行 ESLint 与 TypeScript 检查。React 和 Fastify 分别构建到 `dist` 和 `dist-server`。Fastify 默认监听 `8080`，把 API 请求转发至 `KOHAKU_WEB_API_UPSTREAM`。构建前会复制根目录文档到 `public/documentation` 并生成目录索引。本站品牌资源位于 `public/images`。

## 工程与主题维护

页面使用 React JSX，公共工程、路由与控件使用 TypeScript。`src/shared/state.tsx` 使用 MobX 保持页面模型；`view` 将模型观察、挂载和清理绑定到 React 生命周期，现有绑定工具连接表单与模型。UnoCSS 继续提供工具类。

### 优先使用 Mina UI

公开页和管理后台固定使用 `@eacsu/mina-ui@0.2.0-alpha.1`。[主稿中的 Mina UI 组件](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=603-3803)展示白垣、苍渊两种主题。新增界面先查组件库的导出与类型。库里有对应控件时，直接引用它，页面负责数据、权限、路由和布局。升级后先核对下表中的保留项。

| 场景 | 组件与接入点 |
| --- | --- |
| 主题与导航 | 两个入口共用 `HubProviders`，顶栏由 `PaperTopBar` 组合 `TopBar`、`ThemeToggle` 和 `Drawer`。面板切换用 `Tabs`，跨路由导航保留链接。 |
| 资源目录 | `CardGrid`、`ResourceCard` 和 `CardAction` 负责卡片结构与主操作。`AccountAvatar` 负责图片懒加载及用户、组织回退。 |
| 表单 | 使用 `Field`、`TextField`、`Input`、`SearchInput`、`Select`、`Checkbox`、`Slider`、`RangeSlider`。`shared/ui.tsx` 处理原有字段校验、模型绑定和选项类型转换。 |
| 浮层与反馈 | 用 `Dropdown` 展示操作菜单，`Popover` 承载路径选择。对话框用 `Dialog`、`ConfirmDialog`。异步回调通过 `shared/feedback.tsx` 使用队列和 `useToast`。 |
| 暂时保留 | 表格、分页、单选、开关、多行输入、文件选择、面包屑、折叠区、标签、行内告警、空状态、结果、描述、统计、进度、骨架及专用编辑器和预览器。保留控件的样式许可见 `src/shared/styles/ELEMENT-LICENSE`。 |

`pnpm test` 包含控件复用检查。`e2e/mina-controls.spec.ts` 覆盖 Markdown 复制、图表、提示和二次确认。切换主题、键盘操作、关闭后焦点、错误与卸载清理也要验证。

用户页与管理页使用各自的 HTML 入口，共用一份构建产物和依赖；首页和管理登录页直接加载，其他路由延迟加载。管理页路由基址为 `/admin`。用户文档地址是 `/docs`，Swagger 地址是 `/api/docs`。

视觉资源的维护入口为：

- `src/shared/styles/tokens.css` 提供 Figma「Semantic · 苍渊白垣」语义变量、品牌色和基础尺寸。
- `src/shared/styles/theme.css` 将主题变量和 `--font-sans`、`--font-mono` 字体别名应用到共享控件。
- `src/shared/PaperTopBar.tsx` 提供公共端与管理端的桌面顶栏和键盘可操作的移动菜单。
- `src/shared/theme.ts` 同步兼容旧的 `localStorage.theme`。首选项由 Mina UI 保存在 `kohaku:theme`。两个 HTML 入口在首帧选定 `data-theme="vallum|abyssus"`，渲染后由共享主题状态接管。
- `public/fonts`：本站提供的 Noto Sans、Noto Sans SC、Roboto Mono 及 OFL 许可。
- `src/shared/DesignIcon.tsx` 与 `public/images/figma`：原始 Figma SVG 及双主题配对；来源见 [资源说明](public/images/figma/README.md)。

修改共享视觉规则时同步维护根目录 `DESIGN.md` 与 `.impeccable/design.json`；后者保存阴影、动效、断点和可独立渲染的控件示例等扩展信息，不替代 CSS。

## 浏览器验证

先启动开发服务，再在另一个终端运行：

```bash
pnpm exec playwright install chromium
KOHAKU_WEB_TEST_URL=http://127.0.0.1:5173 pnpm run test:e2e
```

`e2e/fixtures.ts` 为常规浏览器回归拦截请求并提供合成数据。`e2e/ui-states.spec.ts` 检查文件、元数据、回退源、数据库查询与导出、对象删除确认、用户验证字段与组织邀请。`e2e/paper-workflows.spec.ts` 补充窄屏校验、主题持久化、令牌失败恢复、组织受限权限与后台仓库筛选。

真实浏览器验收会注册账户、创建令牌和仓库、写入文件及更新组织成员，使用带独立数据库、S3 与 lakeFS 的隔离 FastAPI 实例。`KOHAKU_WEB_LIVE=1` 启用会话、令牌和上传用例。`HF_VERIFY_ACTORS` 指向隔离账号文件，启用组织用例。`HF_VERIFY_SERVER_ENV` 指向隔离服务配置，启用后台仓库与运维检查。文件由 `scripts/verify_services.py --keep` 生成，复现命令见验证记录。 [真实验收记录](../../docs/validation/ui-sync.md)

## Figma 对照截图

`e2e/figma-routes.json` 记录设计画板与路由、状态的对应关系；映射数量不等于已逐一验证的页面数量。`e2e/design-fixtures.ts` 是截图专用的合成样例，模拟时间与内容，不参与生产代码。

Vite 或 Fastify Web 服务运行后，在当前目录运行 Astra 对照检查。[`e2e/astra-routes.json`](e2e/astra-routes.json) 将 18 个界面状态分别关联到白垣和苍渊画板。脚本会打开弹窗、执行示例只读查询，并对 14 个桌面状态额外检查 320 至 1920 像素之间的 11 种宽度。

```bash
KOHAKU_VISUAL_OUTPUT=../../.impeccable/review/astra node scripts/compare-ui.mjs --astra
```

运行 `node scripts/compare-ui.mjs` 可检查原有的全站页面。两种模式都只访问前端并拦截样例请求，不会写入 Figma。

脚本使用 Node.js 24 原生 TypeScript 导入和 Playwright Chromium。`KOHAKU_WEB_TEST_URL` 可覆盖默认地址 `http://127.0.0.1:5173`，`KOHAKU_VISUAL_OUTPUT` 可覆盖默认输出目录 `.impeccable/review`。输出包含双主题的完整页面截图和 `capture-report.json`，并记录捕获状态的页面溢出和运行时错误。

截图、追踪与临时 Figma 导出保留在本地，不提交为产品资源。实际覆盖宽度、审阅样本和未执行的检查见 [验证记录](../../docs/validation/ui-sync.md)。
