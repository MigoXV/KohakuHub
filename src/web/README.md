# KohakuHub 前端

React 与 TypeScript 前端，用户界面和管理界面位于 `src/hub`、`src/admin`。品牌资源、页面内容、UnoCSS 类名、原 Element 主题和亮暗色行为沿用迁移前的界面。

## 构建

```bash
pnpm install --frozen-lockfile
pnpm run lint
pnpm run build
```

产物固定输出到 `dist`，由 `kohakuhub.main:app` 提供。构建前会复制根目录文档到 `public/documentation`，并生成目录索引；原有品牌资源保留在 `public/images`。

## 维护

页面使用 React JSX。公共工程、路由与控件使用 TypeScript，原有 JavaScript 业务函数保留渐进类型迁移的空间。`src/shared/state.tsx` 使用 MobX 保持页面模型，使异步操作与状态在 React 渲染间稳定；`view` 将模型观察、挂载和清理绑定到 React 生命周期。界面由 React DOM 渲染，不依赖 Vue、Pinia 或 Element Plus 组件运行时。

`src/shared/ui.tsx` 为 React 控件，沿用原主题的 DOM 类名。主题 CSS 来源及 MIT 许可证见 `src/shared/styles/ELEMENT-LICENSE`。维护控件时应同时验证键盘操作、标签、加载和错误状态，以及卸载时的清理。

用户页与管理页使用各自的 HTML 入口，共用一份构建产物和依赖；首页和管理登录页直接加载，其他路由延迟加载。管理页路由基址为 `/admin`。用户文档地址是 `/docs`，Swagger 地址是 `/api/docs`。

## 浏览器验证

```bash
pnpm run dev
KOHAKU_WEB_TEST_URL=http://127.0.0.1:5173 pnpm run test:e2e
```

Playwright 使用固定 API 数据检查公开页、认证页、管理端、移动菜单和实际交互。通过 `KOHAKU_WEB_TEST_URL` 指定测试地址，默认 `http://127.0.0.1:5173`。
