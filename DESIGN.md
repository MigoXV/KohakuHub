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
  title:
    fontFamily: '"Noto Sans", "Noto Sans SC", system-ui, sans-serif'
    fontSize: 20px
    fontWeight: 500
    lineHeight: 28px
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
  control: 3px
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
    padding: 0 16px
    height: 40px
  button-secondary:
    backgroundColor: var(--surface)
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 0 16px
    height: 40px
  button-text:
    backgroundColor: transparent
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 0 16px
    height: 40px
  input:
    backgroundColor: var(--surface)
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 0 15px
    height: 40px
  navigation-tabs:
    textColor: var(--text-secondary)
    height: 48px
  repository-tag:
    backgroundColor: var(--selected)
    textColor: var(--text-primary)
    rounded: "{rounded.control}"
    padding: 2px 8px
  card:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    rounded: "{rounded.av-radius-sm}"
    padding: 20px 0
  dialog:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    rounded: "{rounded.av-radius-md}"
    padding: 24px
  dialog-create-user:
    backgroundColor: var(--surface)
    textColor: var(--text-primary)
    rounded: 0px
    padding: 32px
    width: 736px
  dialog-search:
    backgroundColor: var(--bg-primary)
    textColor: var(--text-primary)
    rounded: 0px
    padding: 32px
    width: 864px
---

# Design System: KohakuHub

## Overview

**Creative North Star: "苍渊·白垣 / ABYSSUS · VALLUM"**

界面继承已接受的 Figma 双主题：安静、连续的背景承载仓库内容与管理操作，细分隔线建立层次，字体、间距和文字对比区分信息。公开界面与管理界面共用这套视觉语言。

本文件记录已实现的视觉系统。设计依据为 [Figma 总览页](https://www.figma.com/design/rEf8Cq1VOGDWwBfYflOspn?node-id=38-2)，功能页补充缺少的状态，归档与备份画板不参与规范。产品事实与任务边界见 [PRODUCT.md](PRODUCT.md)。

**Key Characteristics:**

- 苍渊与白垣使用相同的语义角色和控件结构。
- 连续表面、细分隔线、少量浮层阴影。
- 本站字体、原始 Figma SVG、克制的文字层级。
- 真实仓库内容与接口状态决定页面内容，测试样例独立保存。

## Colors

苍渊采用冷暗背景与浅蓝强调，白垣采用浅石色背景、深色文字和灰绿强调。规范色值位于文首；运行时以 [tokens.css](src/web/src/shared/styles/tokens.css) 为唯一色值来源。

机器可读扩展仅为这些锁定色值补充显示名称和角色，不生成或认可额外色阶。

### Primary

- 苍渊的 `accent`、`accent-strong` 和 `accent-muted` 分别服务强调填充、链接与选中内容；主按钮由 `button-primary-bg` / `button-primary-text` 适配。
- 白垣采用同名语义角色；主按钮使用深色填充和浅色文字，链接与焦点仍保留灰绿语义。不要从浅色主题反色推导深色主题。

### Neutral

- `bg-primary` 是页面连续底色，`bg-secondary` 用于次级区域与表头，`surface` 用于输入和控件表面。
- `border` 承担普通分隔，`border-strong` 用于加强边界；`text-primary`、`text-secondary`、`text-tertiary` 依次区分正文、辅助信息与弱信息。
- `hover` 与 `selected` 表达交互状态，`focus` 为键盘焦点提供独立颜色。白垣的 `surface-raised` 在 [theme.css](src/web/src/shared/styles/theme.css) 中映射到 `surface`。

成功、警告、危险和信息色仅承担功能状态。保留锁定的 `av-*` 品牌色名称；页面优先引用语义变量，不新增页面私有的近似色。

主题偏好仍保存为 `localStorage.theme=light|dark`；[theme.ts](src/web/src/shared/theme.ts) 将其映射为根元素的 `data-theme=vallum|abyssus`，并兼容原有 `dark` 类名。

## Typography

正文与标题使用 Noto Sans、Noto Sans SC 及系统无衬线回退；代码、预格式文本与等宽内容使用 Roboto Mono。字体由 [public/fonts/fonts.css](src/web/public/fonts/fonts.css) 从本站加载，许可文件同目录保存。

[theme.css](src/web/src/shared/styles/theme.css) 的 `--font-sans` 与 `--font-mono` 别名供已有页面样式引用，与上述字体族保持一致。

文首的 `display` 来自首页标题，`headline` 来自公开页常规标题，`title` 来自表单侧栏和区块标题，`body` 来自全局正文，`label` 来自紧凑元信息。管理页标题保留页面样式的行高（36px）。不要把某个页面的标题尺寸推广为所有页面的统一尺寸。

移动发现页采用页面标题（24px / 32px，700）、仓库名称（16px / 24px，600）与作者、更新时间（12px / 16px）的专用层级。桌面发现列表、首页紧凑列表和个人页列表保留各自密度。来源见 [RepoListPage.css](src/web/src/hub/components/pages/RepoListPage.css) 与 [RepoList.css](src/web/src/hub/components/repo/RepoList.css)。

## Layout

公开页与管理页使用公共页头（64px）。常规公开页面外框最大宽度（1280px）包含两侧内边距（各24px），因此在桌面视口（1440px）下实际内容宽度为（1232px），左边界位于（104px）。首页单独采用桌面侧边距（32px）、移动侧边距（24px）；不要将首页边距应用于所有页面。

常规页面在移动断点（最大767px）下采用两侧内边距（16px），双栏表单与仓库阅读区按对应页面样式折为单栏。页头在平板及以下宽度（最大1023px）切换紧凑导航。宽表格、代码和横向标签在其自身区域内滚动，页面最小支持宽度为（320px）。

基础间距单位见文首 `av-space`；现有实现重复使用半步与多个步长，表单组间距通常为（24px），双栏表单间隙为（64px）。移动发现列表保留可收缩的内部列（292px，最大100%）与列表最低节奏（172px），避免用全屏宽度拉开元信息与计数。

设置页保留 Figma 的页面专用标签宽度：账户为（56px / 108px / 78px），仓库为（57px / 113px / 84px / 114px），标签间距均为（32px），窄屏通过横向滚动容纳。该规则来自 [用户端公共页面样式](src/web/src/hub/style.css)，不推广到其他标签组。

## Elevation & Depth

页面与普通内容分区默认平面化，使用色调和细线表达层次。普通卡片没有投影，未指定页面覆盖的弹窗使用共享浮层阴影；创建用户与全局搜索弹窗明确取消投影。阴影、焦点与动效扩展记录在 [.impeccable/design.json](.impeccable/design.json)，共享 CSS 来源为 [theme.css](src/web/src/shared/styles/theme.css)，页面覆盖见 Components。

共享交互的基础时长为（160ms），锁定的缓动定义于 `--av-transition`；按钮适配层使用同样的时长切换背景与边框。尊重 `prefers-reduced-motion`，不为对齐设计稿添加装饰性入场动画。

## Shapes

细描边和轻微圆角构成控件语言。控件圆角独立于品牌半径阶梯：按钮、输入、标签使用文首 `control`；共享卡片和弹窗未被页面覆盖时分别使用 `av-radius-sm` 与 `av-radius-md`。已同步的创建用户、回退源、注册邀请与全局搜索弹窗使用方角；管理页卡片及公开页连续分区常用透明底与零圆角。品牌保留 `av-radius-lg` 供现有需要它的区域使用。头像可使用圆形，不据此将普通控件改为胶囊。

一般边界为细线（1px），选中标签通过下划线（2px）表达。键盘焦点保留描边（2px）与偏移（2px），不要依赖颜色变化作为唯一焦点提示。

## Components

React 控件位于 [ui.tsx](src/web/src/shared/ui.tsx)，[theme.css](src/web/src/shared/styles/theme.css) 将锁定品牌变量适配到既有 DOM 类名。现有类名不代表引入 Element Plus 组件运行时，也不授权增加新的组件库。

### Buttons

默认按钮高度（40px），左右内边距（16px）；紧凑按钮高度（32px），左右内边距（12px），字号（13px）。主按钮使用主题专用的前景与背景变量；次按钮使用 `surface` 和细边框；文字按钮保持透明底。悬停与键盘焦点使用对应主题状态，禁用态降低可见度并保留禁止交互状态。

### Chips

标签使用紧凑圆角、语义底色与正文色，列表标签可换行。移动发现页的任务标签采用强调色细描边与透明底，保留既有页面变体。

### Cards / Containers

连续页面分区优先保持透明、无外框、无投影。共享卡片默认使用页面底色、细边框及小圆角，标题内边距为（16px 0），正文为（20px 0）；这些仅是未被覆盖的默认值。公开页 `.card` 以及管理页的共享卡片覆盖为透明底、零圆角、无外框，管理页卡片正文内边距也覆盖为（0）。来源见 [公开页样式](src/web/src/hub/style.css) 和 [管理页公共样式](src/web/src/admin/styles/admin-common.css)。不要将所有列表项包成独立卡片。

### Inputs / Fields

输入与选择控件默认高度（40px），左右内边距（15px），使用 `surface` 与内部细描边。聚焦时将描边切换到 `focus`，占位与辅助文字使用 `text-secondary`，表单错误使用危险语义。保留加载、禁用、错误和清理行为。

### Navigation

桌面导航与正文共享字体，移动使用菜单入口。标签高度（48px），默认间距（32px），默认文字为辅助色，选中为正文色与强调下划线；设置页标签宽度遵循 Layout 中的页面专用规则。

### Dialogs

共享弹窗未指定页面覆盖时，使用页面底色、细边框、中号圆角与浮层阴影，内边距（24px），最大宽度为视口减去（32px）。标题与操作区通过留白分隔；保留取消、确认、Escape、焦点与原有表单行为。以下已实现的页面变体优先于共享默认值：

| 页面变体 | 桌面外观与位置 | 来源 |
| --- | --- | --- |
| 创建用户 | 宽（736px），顶部（112px），方角，内边距（32px），`surface` 背景、加强边框、无投影；移动端内边距与顶部均为（24px） | [页面](src/web/src/admin/pages/users.jsx)、[样式](src/web/src/admin/pages/users.css) |
| 回退源 | 宽（736px），方角，内边距（32px），其余沿用共享表面与阴影；移动端内边距（24px） | [页面](src/web/src/admin/pages/fallback-sources.jsx)、[样式](src/web/src/admin/pages/fallback-sources.css) |
| 创建注册邀请 | 宽（736px），方角，内边距（32px），保留该页自己的表单布局 | [页面](src/web/src/admin/pages/invitations.jsx)、[样式](src/web/src/admin/pages/invitations.css) |
| 全局搜索 | 宽（864px），顶部（112px），方角，内边距（32px），页面底色、无投影；移动端内边距与顶部均为（24px） | [组件](src/web/src/admin/components/GlobalSearch.jsx)、[样式](src/web/src/admin/components/GlobalSearch.css) |

组织成员邀请为另一条现有流程，宽（550px），沿用共享弹窗默认外观；见 [组织成员设置](src/web/src/hub/pages/organizations/[org]/settings.jsx)。不要将注册邀请的页面覆盖套用到组织成员邀请。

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
- **Don't** 新增近似色、替代字体或新的 UI 组件库。
- **Don't** 把首页、移动发现页或设置页的专用布局推广为全站默认。
- **Don't** 将真实列表和文档替换为硬编码设计样例。
- **Don't** 以通用卡片和装饰阴影拆散连续内容表面。
