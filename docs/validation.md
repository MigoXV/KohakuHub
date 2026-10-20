# React、Poetry 与 FastAPI 迁移验收

日期：2026-10-20。分支：`feature/poetry-react-web`。迁移前的工作区保存于提交 `fa723a2`。

## 交付与检查

- `src` 中只有 `kohakuhub` 和 `web` 两个目录。
- Python 使用 Poetry、Python 3.10 和锁文件；前端使用 pnpm、React 与 TypeScript。
- 用户端与管理端共用一个前端工程，生成各自 HTML 入口，由 FastAPI 同源提供。
- 页面、品牌资源、主题、编辑器、Markdown、数据预览和上传协议沿用原实现；没有 Vue 或 Pinia 运行时。
- `poetry check --lock`、前端 lint/TypeScript 检查和生产构建通过。
- 后端 28 项测试通过，包含认证会话、HTML/API 边界、HEAD、ETag、Range、缓存与并发。
- 前端 2 项生命周期测试通过，验证复用视图的属性更新、回调更新与卸载时的观察清理。
- Playwright 36 项测试通过，包含真实 HTTP 登录后刷新设置页，以及固定数据下的页面、管理端、移动端、文件哈希/预上传/提交和编辑器导航保护。
- Docker 镜像构建、容器 CLI、ASGI 导入和容器内 HTTP 检查通过。
- 开发模式强制清空依赖优化缓存后，6 项冒烟测试通过。两个 HTML 入口及其依赖统一预构建，避免首次打开图表或编辑器触发整页刷新、清空内存中的管理令牌。

本机使用 Python 3.10.18、Poetry 2.2.1、Node.js 24.18.0 和 pnpm 10.33.0。浏览器测试使用 Playwright Chromium。下面的结果来自本地共享机器，不是生产容量承诺。

## 外观

在 1440 × 1000 视口、亮色主题和相同空仓库响应下，首页与登录页的完整截图和原 Vue 生产构建逐像素一致。原工作区修改过的品牌 SVG 文件迁移前后 SHA-256 一致。

[像素比较原始结果](validation/visual.json)、[React 首页截图](validation/react-home.png)、[React 登录页截图](validation/react-login.png)。该比较只覆盖这两个页面和上述视口。

## 首屏

原 Vue 构建和 React 构建均通过本地 FastAPI 提供，使用相同 API 固定响应。每个版本使用 7 个全新浏览器上下文，表中为中位数；资源大小是解码后的大小。

| 指标 | 原 Vue | React |
| --- | ---: | ---: |
| FCP | 156 ms | 212 ms |
| LCP | 188 ms | 212 ms |
| DOMContentLoaded | 105.3 ms | 134.0 ms |
| 首屏 JavaScript | 461.3 KiB | 500.6 KiB |
| 首屏 CSS | 417.1 KiB | 441.2 KiB |
| 首屏资源请求 | 9 | 5 |

最终首页直接加载，其他业务页按路由延迟加载，避免首页动态导入串行等待。React 的 JavaScript 比原版增加约 8.5%，本轮 LCP 增加 24 ms；迁移没有使所有首屏指标变快。

[浏览器原始采样](validation/browser.json)。

## 连续导航

预热后执行 60 轮“首页 → 模型列表 → 登录 → 首页”，共 180 次页面切换，每阶段强制 GC 后读取 Chromium 指标。

| 指标 | 预热后 | 90 次切换后 | 180 次切换后 |
| --- | ---: | ---: | ---: |
| JS 堆 | 4.58 MiB | 5.27 MiB | 5.47 MiB |
| DOM 节点 | 256 | 256 | 256 |
| 事件监听器 | 178 | 178 | 178 |

运行错误为 0。堆内存有增长，后半程增量低于前半程；本次短时测试不构成长时间无泄漏的证明。

## HTTP 持续负载

单个 Uvicorn 工作进程，临时 SQLite，外部存储初始化关闭（`lifespan=off`），日志级别 WARNING。混合请求首页、管理端深层页面、健康接口、站点配置、全部首屏 JS/CSS 和预期返回 404 的未知 API，并检查响应类型。

| 指标 | 结果 |
| --- | ---: |
| 并发 | 16 |
| 持续时间 | 60.02 s |
| 请求总数 | 25,540 |
| 吞吐量 | 425.52 请求/s |
| P50 | 32.13 ms |
| P95 | 88.22 ms |
| P99 | 103.93 ms |
| 错误 | 0 |
| 服务 RSS | 154.10 → 167.14 MiB |
| 文件描述符 | 24 → 24 |
| 线程 | 142 → 147 |

[HTTP 原始结果及请求路径](validation/http.json)。

## 验证范围

真实登录测试通过 HTTP 和临时 SQLite 检查用户注册、Cookie 会话与受保护页面刷新。浏览器上传测试使用固定后端响应，验证前端哈希、预上传请求和提交内容。

真实 MinIO/lakeFS 联调因公开镜像拉取被仓库返回 `unauthorized` 而未完成。上述结果不覆盖真实对象存储、Git/LFS 大文件传输、lakeFS 提交性能或数据库迁移至现有生产数据。

## 重现

```bash
poetry check --lock
pnpm --dir src/web run lint
pnpm --dir src/web run build
poetry run pytest tests -q
pnpm --dir src/web run test
KOHAKU_WEB_TEST_URL=http://127.0.0.1:48888 pnpm --dir src/web run test:e2e
poetry run python scripts/benchmark_web.py --url http://127.0.0.1:48888 --concurrency 16 --requests 1000 --seconds 60
```

浏览器基准：`KOHAKU_WEB_TEST_URL=<React地址> KOHAKU_BASELINE_URL=<原构建地址> pnpm --dir src/web exec node scripts/benchmark-browser.mjs`。输出默认写到 `/tmp/kohaku-browser-benchmark.json`。运行真实登录测试需设置 `KOHAKU_WEB_LIVE=1`，仅用于可丢弃数据库的实例。
