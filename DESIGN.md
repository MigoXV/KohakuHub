---
name: KohakuHub
description: 苍渊·白垣双主题界面规范，记录已同步的 Figma 视觉与现有 React 控件。
colors:
  av-abyss: "#080a0d"
  av-nocturne: "#111820"
  av-forged-blue: "#273746"
  av-startrace: "#607d99"
  av-first-light: "#9fc4e2"
  av-starleaf: "#e7eef4"
  av-pale-stone: "#f8f7f2"
  av-ivory: "#eeece5"
  av-patina-mist: "#dce4e0"
  av-verdigris-frost: "#afc2bc"
  av-rampart-shade: "#637774"
  av-ink-bone: "#252a2a"
  av-success: "#6f8f83"
  av-warning: "#b09464"
  av-danger: "#a96f74"
  av-info: "#607d99"
  modal-mask: "rgb(8 10 13 / 28%)"
  abyssus-bg-primary: "#080a0d"
  abyssus-bg-secondary: "#0b0f13"
  abyssus-surface: "#111820"
  abyssus-surface-subtle: "#151e27"
  abyssus-surface-raised: "#1a2530"
  abyssus-selected: "#1d2b37"
  abyssus-hover: "#16212a"
  abyssus-border: "#273746"
  abyssus-border-strong: "#3a5268"
  abyssus-text-primary: "#e7eef4"
  abyssus-text-secondary: "#aab7c3"
  abyssus-text-tertiary: "#7c8b98"
  abyssus-accent: "#9fc4e2"
  abyssus-accent-strong: "#b4d2e9"
  abyssus-accent-muted: "#607d99"
  abyssus-on-accent: "#080a0d"
  abyssus-focus: "#789fbe"
  vallum-bg-primary: "#f8f7f2"
  vallum-bg-secondary: "#f3f1ea"
  vallum-surface: "#fcfbf8"
  vallum-surface-subtle: "#eeece5"
  vallum-surface-raised: "#fcfbf8"
  vallum-selected: "#e3e9e5"
  vallum-hover: "#edf1ee"
  vallum-border: "#d8dcd7"
  vallum-border-strong: "#c7cdc8"
  vallum-text-primary: "#252a2a"
  vallum-text-secondary: "#656c69"
  vallum-text-tertiary: "#858d89"
  vallum-accent: "#afc2bc"
  vallum-accent-strong: "#5d706c"
  vallum-accent-muted: "#dce4e0"
  vallum-on-accent: "#252a2a"
  vallum-focus: "#78968f"
typography:
  display:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 32px
    fontWeight: 500
    lineHeight: 40px
  headline:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 28px
    fontWeight: 500
    lineHeight: 40px
  headline-admin:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 28px
    fontWeight: 500
    lineHeight: 36px
  headline-discovery-mobile:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
  title:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 20px
    fontWeight: 500
    lineHeight: 28px
  title-dialog:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 20px
    fontWeight: 500
    lineHeight: 28px
  title-discovery-repository-mobile:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
  title-discovery-filter:
    fontSize: 18px
    fontWeight: 500
    lineHeight: 28px
  title-discovery-card:
    fontSize: 16px
    fontWeight: 500
    lineHeight: 24px
  label-compact-control:
    fontSize: 13px
    fontWeight: 400
  label-card-badge:
    fontSize: 11px
    fontWeight: 400
  body:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
  mono:
    fontFamily: '"Roboto Mono", monospace'
rounded:
  control: 6px
  av-radius-sm: 6px
  av-radius-md: 8px
  av-radius-lg: 12px
spacing:
  av-space: 8px
components:
  button-primary:
    backgroundColor: var(--button-primary-bg)
    textColor: var(--button-primary-text)
    rounded: "{rounded.control}"
    padding: 0 14px
    height: 40px
  button-secondary:
    backgroundColor: transparent
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 0 14px
    height: 40px
  button-text:
    backgroundColor: transparent
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 0 14px
    height: 40px
  input:
    backgroundColor: transparent
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 0 14px
    height: 40px
  navigation-header:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    padding: 0 32px
    height: 64px
  navigation-tabs:
    textColor: var(--text-secondary)
    height: 48px
  dropdown:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
  repository-tag:
    backgroundColor: var(--selected)
    textColor: var(--text-primary)
    rounded: 3px
    padding: 2px 8px
  card:
    backgroundColor: transparent
    textColor: var(--text-primary)
    rounded: 3px
    padding: 14px
  dialog:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    typography: "{typography.title-dialog}"
    rounded: "{rounded.av-radius-lg}"
    padding: 24px
  dialog-create-user:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    rounded: "{rounded.av-radius-lg}"
    padding: 24px
    width: 720px
  dialog-search:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    rounded: "{rounded.av-radius-lg}"
    padding: 24px
    width: 864px
---

# Design System: KohakuHub

## Overview

**Creative North Star: "苍渊·白垣 / ABYSSUS · VALLUM"**

双主题使用连续的页面底色。细分隔线组织仓库内容和管理操作，字体、间距和文字对比区分信息层级。公开界面与管理界面共用这套视觉语言。

本文件记录已实现的视觉系统。设计依据为 [Figma 总览页](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn?node-id=38-2)，功能页补充缺少的状态，归档与备份画板不参与规范。产品事实与任务边界见 [PRODUCT.md](PRODUCT.md)。

**Key Characteristics:**

- 苍渊与白垣使用相同的语义角色和控件结构。
- 连续表面、细分隔线与轻量弹窗遮罩。
- 本站字体、原始 Figma SVG、克制的文字层级。
- 真实仓库内容与接口状态决定页面内容，测试样例独立保存。

## Colors

苍渊采用冷暗背景与浅蓝强调，白垣采用浅石色背景、深色文字和灰绿强调。运行时通过 Token 对应 Figma 的「Semantic · 苍渊白垣」两套模式。 [tokens.css](src/web/src/shared/styles/tokens.css)

机器可读扩展仅为这些锁定色值补充显示名称和角色，不生成或认可额外色阶。

### Primary

- 苍渊的 `accent`、`accent-strong` 和 `accent-muted` 分别服务强调填充、链接与选中内容；主按钮由 `button-primary-bg` / `button-primary-text` 适配。
- 白垣采用同名语义角色；主按钮使用深色填充和浅色文字，链接与焦点仍保留灰绿语义。不要从浅色主题反色推导深色主题。

### Neutral

- `bg-primary` 是页面连续底色，`bg-secondary` 用于次级区域与表头，`surface` 用于输入和控件表面。
- `border` 承担普通分隔，`border-strong` 用于加强边界。`text-primary`、`text-secondary`、`text-tertiary` 依次区分正文、辅助信息与弱信息。
- `hover` 与 `selected` 表达交互状态，`focus` 为键盘焦点提供独立颜色。白垣的 `surface-raised` 映射到 `surface`，苍渊使用独立的浮层表面。

成功、警告、危险和信息色仅承担功能状态。保留锁定的 `av-*` 品牌色名称；页面优先引用语义变量，不新增页面私有的近似色。

主题偏好由 Mina UI 保存在 `kohaku:theme`。首次加载兼容旧的 `localStorage.theme=light|dark`。公开端与管理端在 HTML 首帧读取偏好，根元素同步使用 `data-theme=vallum|abyssus` 与原有 `dark` 类名。渲染后的控件和编辑器共用同一主题。 [主题状态](src/web/src/shared/theme.ts)

## Typography

正文与标题使用 Noto Sans、Noto Sans SC 及系统无衬线回退；代码、预格式文本与等宽内容使用 Roboto Mono。字体由 [public/fonts/fonts.css](src/web/public/fonts/fonts.css) 从本站加载，许可文件同目录保存。

[theme.css](src/web/src/shared/styles/theme.css) 的 `--font-sans` 与 `--font-mono` 别名供已有页面样式引用，与上述字体族保持一致。

文首的 `display` 来自首页标题，`headline` 来自公开页常规标题，`title` 来自表单侧栏和区块标题，`body` 来自全局正文，`label` 来自紧凑元信息。管理页标题沿用 28px 字号、36px 行高，共享弹窗标题为 20px 字号、28px 行高。 [管理页公共样式](src/web/src/admin/styles/admin-common.css) · [共享样式](src/web/src/shared/styles/theme.css)

资源目录按容器可用宽度排版。低于 624px 为单列，达到 624px 为两列，达到 944px 为三列。每列最小目标宽度为 304px，单列间距 12px，多列间距 16px。个人主页最多两列，每类概览最多展示 6 个仓库。

每个仓库链接使用透明底、1px 细边框和 3px 圆角。鼠标悬停时只加强边框，键盘聚焦时还有焦点描边。桌面页标题 28px，仓库名 16px，所有者使用次要文字色，辅助信息 13px。名称区预留两行共 48px，短名称从首行开始，长名称最多显示两行。下载量与喜欢数靠左，更新时间靠右，同一行的统计信息底部对齐。简介、任务、格式和数量按接口实际返回显示，单列下条目高度随内容变化。

模型和数据集发现页在仓库名称左侧显示 24px 所有者头像，名称及下方信息沿同一左边线排列。

合集与存储桶沿用相同网格、透明底、细描边和两行标题区。

## Layout

[Astra 设计参考](https://www.figma.com/design/2MOYllIFr27jnZW8l2OvUJ/?node-id=2008-176) 覆盖发现页、个人仓库列表、仓库详情和操作弹窗。公开页顶栏高 64px，品牌和导航靠左，搜索与账户靠右。1100px 以下顶栏高 56px，搜索可展开，Escape 收起并返回焦点。管理页顶栏默认高 64px，容器宽度不超过 600px 时高 56px。Astra 内容最大宽度 1248px，1440px 下左右各留 96px，窄屏最小边距 32px，手机 20px。[共享顶栏](src/web/src/shared/PaperTopBar.tsx)

Astra 公开页在宽度小于 768px 时将顶栏、正文和页脚边距一起缩为 20px。平板上即使导航收进菜单，三处仍保留 32px 边距。窄屏主题切换位于菜单内。其他常规页面的正文在 768px 以下默认保留 16px 边距。认证表单最大宽 400px，在 390px 视口下为 350px。宽表格、代码和横向标签在各自区域内滚动，页面最小支持宽度为 320px。 [顶栏样式](src/web/src/shared/styles/top-bar.css)

基础间距单位见文首 `av-space`。表单组间距通常为 24px，双栏表单间隙为 64px。发现页在 1100px 起使用 224px 左侧筛选栏，仓库网格和筛选栏间隔 64px，窄屏通过弹层筛选。仓库正文和 296px 右栏之间最多留 48px，900px 以下右栏移至正文后。工具栏操作高 36px，表单控件高 40px。

仓库页签间隔 20px，选中项使用 1px 直线，设置入口按权限显示。仓库设置采用侧导航，窄屏横向滚动。组织详情保留内部滚动区，组织目录和创建页使用普通页面流。 [公开页样式](src/web/src/hub/style.css)

### 顶栏和管理后台

公开页与管理页的顶栏沿用页面底色，去掉横贯视口的底线，公开页当前入口保留短下划线，后台通过文字颜色标明当前分组或入口。公开页的访客、登录态和仓库子路由共用这条规则。

管理后台的导航和正文左右对齐。正文最大宽度为 1536px，桌面最小边距为 32px。低于 1100px 时边距为 20px，顶栏容器小于 960px 时折叠导航。低于 768px 时边距为 16px，页标题为 24px。统计、趋势、排行和辅助操作采用 48px 的区块间距，手机上缩为 32px。数据行与图表保留用于对齐读数的细线。

[总览](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=12-24947) 在出现超额时优先显示提醒。主指标为仓库数、累计提交和账户存储用量。用户、组织与 LFS 历史记录排在辅助行。趋势图默认展示近 30 天的提交，切换指标时保留所选的 7、30 或 90 天范围。按 UTC 自然日补齐缺失日期。空数据、加载失败和重试在对应区域处理。

用户、仓库、邀请、回退源、提交和运维记录在手机上按条排列。排序入口保留在列表上方，操作和数据放在同一条记录中。数据库查询的列由结果决定，宽表格在结果区域横向滚动。[运行与凭据](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=590-10339) 保留六个视图，缓存读数先显示用量和计数，详细原始数据可展开。

## Elevation & Depth

共享卡片和模态弹窗使用表面色与 1px 边界，不加投影。毛玻璃菜单使用轻投影。模态遮罩沿用页面底色，白垣为 10%，苍渊为 16%，并虚化其下方内容 8px。动效扩展与组件预览记录在设计侧车。 [设计侧车](.impeccable/design.json)

共享交互的基础时长为（160ms），锁定的缓动定义于 `--av-transition`；按钮适配层使用同样的时长切换背景与边框。尊重 `prefers-reduced-motion`，不为对齐设计稿添加装饰性入场动画。

## Shapes

Mina UI 按钮、输入框和菜单使用 6px 圆角，扁平资源卡片使用 3px 圆角，模态弹窗使用 12px 圆角，头像使用圆形。

一般边界为细线（1px），选中标签通过下划线（1px）表达。键盘焦点保留描边（2px）与偏移（2px），不要依赖颜色变化作为唯一焦点提示。

## Components

公开页和后台优先引用 [Mina UI 0.4.0 与 Mina Charts 0.4.0](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn/KohakuHub?node-id=603-3803) 已有的组件。业务适配与保留控件记录在 [前端维护说明](src/web/README.md#优先使用-mina-ui)。

### Buttons

常规按钮最小高度 40px，左右内边距 14px，紧凑按钮高度 32px。主按钮使用主题专用前景与背景色。次按钮使用细边框，文字按钮保持透明底。

### Chips

标签使用紧凑圆角、语义底色与正文色，列表标签可换行。Astra 列表使用普通文字显示任务与格式。

### Cards / Containers

资源目录使用 `CardGrid` 和 `ResourceCard`。卡片四周内边距 14px，头像与标题间隔 8px。管理统计和连续内容分区保持透明、无外框、无投影。

组织目录的简介行使用 `ContentListItem`。组织内仓库和后台搜索在 `ContentList` 中使用 `ListRow`。组织仓库行高 52px，下载次数靠右。后台搜索行高 60px，名称和说明分两行，分类和状态占两侧。

模型、数据集和应用空间保留文件、提交记录两个页签。文件目录用 `FileBrowser`，路径用 `Breadcrumb`。宽度从 900px 起由列表内部滚动，局部工作条和表头保持可见。较窄的页面跟随文档滚动。文件页保留版本、路径、条数、搜索与有权限的上传操作。删除文件夹放在更多菜单内。当前版本含原生 Xet 文件时才在文件页签显示标记，具体文件按自身映射显示。

桌面文件行高 44px，最近提交摘要占一行。提交页使用 `VersionGraph`，每行 36px，关系、说明、提交者、时间和编号按列对齐。关系未知的节点不画推测连线。宽度低于 900px 时，改用 `VersionHistory`，每条两行，高 68px。点击说明进入详情，复制按钮显示前八位并复制完整编号。相对时间保留完整日期提示。

提交详情使用 `VersionDetails` 展示版本、作者与父版本。`FileChanges` 中每次展开一个文件，再次选择可收起。说明文档内的受限 Mermaid 图保留原因和可展开的原始代码。

模型和数据集的元数据使用通栏布局，页首放版本选择、提交短号和 README 链接。属性按任务、框架、格式、许可证、标签等信息分组，权重参数按当前版本展示。活动、配额与文档目录留在概览。字段表可按名称过滤，常规行高 36px，长字段可以换行。桌面端优先选中有分布的字段，右侧一次显示一个字段的统计。窄屏在选中行下方展开，并标明抽样范围。

数据工作台保留全局导航和仓库页签。直接打开时收起仓库页头，从其他页签进入时用 220ms 向上收起。启用减少动态效果时直接切换。页签末尾的按钮可恢复页头。SQL 默认收起，桌面端用 Mina UI 的 `Sidebar`，初始宽度 360px，允许在 280 至 600px 范围内调节，同时为表格至少保留 520px。视口小于 900px 或工作区宽度不足 800px 时使用右侧 `Drawer`。边栏只记忆宽度，查询草稿按版本、快照与文件在页面会话内隔离。

下载量与后台活动共用 `TimeSeriesChart`，后台保留 UTC 日期刻度和周期汇总。数据集表头使用紧凑直方图或类别占比条，缺少数据时保留说明。

### Inputs / Fields

输入与选择控件默认高度 40px，使用组件库的表面色与细描边。聚焦使用 `focus`，占位与辅助文字使用 `text-secondary`。校验时输入框显示危险色边界，消息位于字段下方并随内容增高。

根文档和内部滚动区共用 Mina UI 滚动条。横向页签保留滚动能力并隐藏滚动条。单值与区间滑块使用 2px 轨道、12px 滑块。强制颜色模式沿用组件库的系统色。

### Navigation

公开页入口直达。后台采用分组顶栏，资源下有提交、存储、配额，系统下有邀请、运行与凭据、回退源、数据库。总览、用户和仓库保留直达。仓库、个人与组织导航用 `TabNav`，页内面板用 `Tabs`，已有视图和筛选范围用 `ViewSwitcher`。横向页签高 36px，间距 20px，字重 400，字号 14px。选中项使用正文色和与文字等宽的 1px 直线，徽标单独排列。悬停只改变文字颜色，去掉整行底线。窄屏单行滚动，选中项自动进入视野。移动菜单支持 Escape、按项跳转及关闭后恢复焦点。

### Dropdowns

桌面下拉菜单锚定触发按钮，毛玻璃表面使用 80% 的主题表面色、24px 背景虚化和 6px 圆角，去掉描边，投影向下 6px、模糊 24px、不透明度 12%。强制颜色模式和不支持虚化的浏览器使用实色底与描边。虚化限于菜单范围，文字与控件保持清晰。毛玻璃菜单内边距 7px，菜单项最小高度 36px，窄屏或触摸设备上为 44px，悬停和键盘焦点使用 `hover`。方向键在可用项间移动，Escape 关闭菜单并恢复触发按钮的焦点。

手机端后台采用两级菜单，返回后焦点回到原分组。公开页手机导航和发现页筛选使用 Mina UI 的 `Drawer`。关闭按钮与底部操作固定，中间内容独立滚动。 [顶栏样式](src/web/src/shared/styles/top-bar.css)

### Dialogs

共享模态弹窗使用实色 `bg-primary`、1px 加强边框和 12px 圆角，默认内边距 24px，最大宽度为视口减去 32px。固定尺寸时，标题与操作区保持可见，内容区域独立滚动。Escape 关闭最上层弹窗，关闭后恢复焦点。

常规弹窗宽 560px，紧凑弹窗宽 420px。创建用户、回退源、注册邀请、组织成员邀请和仓库克隆均使用 720px 的大尺寸。后台全局搜索固定为 864×600px，仓库详情为 960×600px。含媒体的数据行详情使用 1120×760px 的 `DialogSplit`，桌面按 3:2 分栏，窄屏上下排列。三类弹窗均受视口约束，低于 768px 时铺满可用屏幕。确认操作用 `ConfirmDialog`，需要校验输入时用 `Dialog` 和 `TextField`。

图标经 [DesignIcon.tsx](src/web/src/shared/DesignIcon.tsx) 配对浅色与深色 SVG。已保留实际引用的原始矢量（28个）；来源与维护要求见 [资源说明](src/web/public/images/figma/README.md)，不要在运行时依赖 Figma 临时资源地址。

## Do's and Don'ts

### Do:

- **Do** 通过共享语义变量同步维护浅色与深色主题。
- **Do** 按页面保留 Figma 的布局、字号与标签宽度，并检查移动布局。
- **Do** 保留真实 API、动态 README、元数据和原有操作状态。
- **Do** 使用本站字体与已登记来源的原始 Figma SVG。
- **Do** 将截图样例与生产内容隔离，并保留键盘焦点和减少动效支持。

### Don't:

- **Don't** 将归档或备份画板覆盖到已接受的总览规则上。
- **Don't** 新增近似色、替代字体或重复实现 Mina UI 已有的控件。
- **Don't** 把首页、移动发现页或设置页的专用布局推广为全站默认。
- **Don't** 将真实列表和文档替换为硬编码设计样例。
- **Don't** 以通用卡片和装饰阴影拆散连续内容表面。
