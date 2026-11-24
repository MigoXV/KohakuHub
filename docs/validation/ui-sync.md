# Figma 界面同步验证记录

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
