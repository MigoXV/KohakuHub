# 上游四月至五月提交对兼容性审阅的影响

核对日期：2026-11-15 UTC。**上游补丁有直接价值，应先纳入升级基线，再复跑夹具判断剩余问题。** 原审阅针对当前分支的实测结论仍成立，但修复建议需要补充已有的上游实现。

## 版本事实

- 实际执行 `git fetch upstream --prune`，并通过 GitHub 查询上游提交及 PR 元数据。
- 上游为 `KohakuBlueleaf/KohakuHub`，`upstream/main` 当前是 `2facb54b71b987ff11bae1083fa395703676632c`，提交时间为 2026-05-08 UTC。
- 当前审阅分支核对前为 `dd61021`，共同基点为 2026-02-04 的 `59a8a16`。
- `git rev-list --left-right --count HEAD...upstream/main` 为 `9 195`：当前分支有 9 个独有提交，上游有 195 个当前分支未包含的提交。这个数量包含合并提交，不等于 195 项独立修复。
- 五月范围的历史含 37 个提交。许多基础兼容修复实际在四月，不能只挑五月的提交。
- [PR #16](https://github.com/KohakuBlueleaf/KohakuHub/pull/16) 于四月合入一批兼容与测试工作；[PR #17](https://github.com/KohakuBlueleaf/KohakuHub/pull/17) 在 2026-05-08 合入后续 fallback、错误、缓存、性能和 UI 工作。

以下属于**上游源码差异核对**，不是对上游完整部署重新执行真实存储测试。原报告的实测证据仍只对应 `3ad3cc0` 的业务源码。

## 与原问题清单逐项对照

| 原编号 | 上游代码的变化 | 判断 |
| --- | --- | --- |
| F01 可见性 / gated | 创建新增 `visibility` 解析；设置同时支持 private/visibility；gated 仍未持久化，false 的类型问题仍在 | 私有创建和更新已有补丁；gated 未解决 |
| F02 分支缓存与去重 | 普通文件去重仍用 `get_file(repo,path)`；File 与 ETag 仍缺少版本维度 | 关键问题仍在；fallback 缓存更新不能替代这项修复 |
| F03 失败提交原子性 | 仍逐个写目标分支及 File 行，再执行 commit，没有完整回滚 | 未发现对应修复 |
| F04 PR 直接写 main | 提交入口先检查 `create_pr`，明确返回 `501 NotImplemented` | 可消除意外写 main 的风险；PR 功能本身仍不支持 |
| F05 parentCommit | 提交处理仍未消费和验证 header.parentCommit | 未发现对应修复 |
| F06 分支 / 标签 | 增加 SDK 标准路径与 startingPoint/tag 请求体，源版本使用 resolve_revision | 主契约已有补丁；组织写成员仍走删除权限检查 |
| F07 缺失入口 | 增加 refs；讨论、Space runtime、Collections、Webhooks 等明确返回 501 | refs 已有实现；501 是声明不支持，不是功能完成；auth-check 等仍待补 |
| F08 提交历史 | 改为数组、authors、ISO 日期，支持 Link 续页 | 已有针对性补丁，需用当前 SDK 复测 |
| F09 错误语义 | 缺失文件增加 EntryNotFound；权限拒绝统一 RepoNotFound；错误头清理空白；GET 重定向带元数据和 no-store | 有实质改善；resolve 仍将 stat 异常统归 EntryNotFound，版本/后端故障区分不完整 |
| F10 列表与分页 | tree 增加 cursor/limit/Link；列表新增自定义 updated 排序，但仍没有 search/filter/direction 等正式支持 | 树分页改善；官方列表语义问题仍在 |
| F11 Git | 认证辅助函数改为同步，修复 coroutine 引起的 500 | 只修一层；receive-pack 仍 TODO，数据集标准 Git 路径仍未发现 |
| F12 元数据 | revision 增加 siblings；tree / paths-info 增加 expand 与 lastCommit | 已有明显改善；LFS 顶层 OID、固定 pointerSize 等细节仍需核对 |
| F13 提交标识 | 默认信息仍截断 SHA，HEAD 在非分支时仍返回原始 revision | 关键差异仍在 |
| F14 编码 | 仍使用 `encoding.startswith("base64")` | UTF-8 与非法编码问题仍在 |
| F15 创建字段 / 幂等 | 重复仓库改为 409，响应带 URL 以支持 SDK exist_ok；初始 files 仍未处理 | 幂等创建已有补丁；初始化文件仍未解决 |
| F16 存储删除 | Quiet 改为 false，使删除计数可用；仓库删除与孤立 namespace 恢复有调整 | 有帮助，但没有修复本环境的 MissingContentMD5，也未消除吞掉 S3 清理错误的问题 |

## 可复用的关键提交

| 提交 | 日期 | 可复用内容 |
| --- | --- | --- |
| [548c9ae](https://github.com/KohakuBlueleaf/KohakuHub/commit/548c9ae) | 04-19 | tree 的 expand、lastCommit、分页等基础改造 |
| [1977a53](https://github.com/KohakuBlueleaf/KohakuHub/commit/1977a53) | 04-20 | 标准分支、标签、refs 等兼容入口 |
| [770cfab](https://github.com/KohakuBlueleaf/KohakuHub/commit/770cfab) | 04-20 | 测试与 Git 认证辅助函数同步修正 |
| [d55e6d2](https://github.com/KohakuBlueleaf/KohakuHub/commit/d55e6d2) | 04-21 | 提交历史格式、revision siblings 与 SDK 测试 |
| [19c2a5c](https://github.com/KohakuBlueleaf/KohakuHub/commit/19c2a5c) | 04-21 | 仓库设置支持 SDK visibility |
| [397b737](https://github.com/KohakuBlueleaf/KohakuHub/commit/397b737) | 04-22 | 重复创建 409 与更广泛 SDK 兼容测试 |
| [69b9205](https://github.com/KohakuBlueleaf/KohakuHub/commit/69b9205) | 04-22 | 明确不支持功能、拒绝 PR 意外直写、错误头契约 |
| [24697d1](https://github.com/KohakuBlueleaf/KohakuHub/commit/24697d1) | 04-23 | resolve GET 302 补元数据头和 no-store |
| [27271a8](https://github.com/KohakuBlueleaf/KohakuHub/commit/27271a8) | 05-02 | fallback 用户/Token/仓库维度缓存与失效 |
| [5f2c315](https://github.com/KohakuBlueleaf/KohakuHub/commit/5f2c315) | 05-05 | 私有仓库拒绝读取时的 HF 错误语义 |
| [9ccc4a9](https://github.com/KohakuBlueleaf/KohakuHub/commit/9ccc4a9) | 05-06 | SDK 1.x 创建仓库时 visibility 支持 |

这是定位补丁的索引，不能把每个提交都视作可独立 cherry-pick 的单文件修改。分支、树、历史和错误协议互相引用；五月的 fallback / L2 缓存还涉及配置、管理接口、redis 客户端及失效挂钩。

## 合入方式与验证重点

使用 `git merge-tree --write-tree --name-only --no-messages HEAD upstream/main` 做了三方合并预演，没有改变当前分支或工作区。结果存在冲突，涉及 Poetry 配置、部署脚本、文档、旧 Vue 前端与 React 迁移后的文件，不能视作一次无冲突更新。

建议在独立升级分支保留当前 Poetry / Typer / React 和双主题布局约定，分批移入后端兼容补丁及对应测试，处理前端对 API 返回格式的依赖。特别是提交历史从对象改为数组后，当前 React 消费端也必须同时适配。

上游 CI 已声明多个 huggingface_hub 版本及 cache 开关的测试矩阵；这有助于建立回归基线，但不代表本项目的 SDK 1.33.0 夹具和未覆盖的原子性、分支缓存场景已经通过。

升级后的第一轮验收应复跑基础 22 项与原扩展探针，重点保留 F02 / F03 / F05 / F13 和 gated 的状态断言。同时验证 F01 私有读写、F04 的 501 无副作用、F06 标准分支/标签和 F08 历史可解析，避免仅以合并完成判定修复完成。
