# KohakuHub 与 Hugging Face Hub 兼容性审阅

日期：2026-11-15 UTC。结论：**基础文件读写可用，但当前版本尚不能作为官方 Hub 的可靠替代端点。** 主要阻碍涉及访问控制、版本隔离、提交原子性和 SDK 契约，而不仅是接口数量。

后续补充：[上游四月至五月提交的影响](hf-compatibility-2026-11-15-upstream.md)。当前分支未包含的上游提交已修复部分问题；应结合该补充选择升级与修复顺序。下文实测仍准确对应所列源码版本，不代表上游最新版存在同样的全部差异。

## 1. 测试对象、方法与边界

- 服务代码：`3ad3cc00ca07374db6ff25a1b3cc7fa62046d13f`，审阅开始时分支为 `feature/ui`。
- 测试夹具：`/workspace/test-bridge/hf-mock`，提交 `934c438`，使用单服务运行模式，分别执行官方端和本地端。
- SDK：实际安装的 `huggingface_hub==1.33.0`；记录其真实 HTTP 请求，而非仅依据旧版文档猜测请求体。
- 官方基准：真实 `https://huggingface.co`，使用已授权的 Token；只操作本轮唯一命名的临时仓库。
- 本地基准：当前源码启动的隔离服务 `http://127.0.0.1:39893`，真实 MinIO `RELEASE.2024-08-29T01-40-52Z`、LakeFS 1.88.0 和独立 SQLite。后端 Python 3.10.18、boto3/botocore 1.43.115。关闭 fallback，确保结果来自本地原生实现。
- **未获得现网部署地址**。本机 `28080`、`48888` 和 `192.168.0.223:28080` 当时未监听。因此本文是当前源码及隔离环境的实测，不能据此宣称现网已完成验收。

测试覆盖模型和数据集的身份查询、仓库创建/删除、普通文件及 LFS 上传、Unicode 路径、指定版本、文件树、下载及 Range、分支/标签、缓存、提交冲突、PR、访问控制和 Git。另对官方 OpenAPI 与本地 OpenAPI 做了逐方法路由清点。

官方接口依据：[Hub API 文档](https://huggingface.co/docs/hub/api)、[官方 OpenAPI](https://huggingface.co/.well-known/openapi.json)、[官方 SDK 参考](https://huggingface.co/docs/huggingface_hub/package_reference/hf_api)。实测响应和当前源码是下文行为结论的直接证据。

官方完整 OpenAPI 快照 SHA-256：`66898d97a05abbe2fb27e04458fc7e082d9f59cc36b4a5c35c9fe9287bff2478`。保留了[相关契约摘录](hf-compatibility-2026-11-15/official-contract-snapshot.json)及[全部 379 个方法的路由清点](hf-compatibility-2026-11-15/api-route-inventory.csv)。官方快照含 310 条路径，本地含 133 条路径；二者范围不同，**这些数量不构成兼容率**。官方 OpenAPI 也没有收录 SDK 使用的所有入口。

## 2. 已执行测试

| 测试 | 官方模型 | 本地模型 | 官方数据集 | 本地数据集 |
| --- | --- | --- | --- | --- |
| 现有基础夹具，每次 22 项 | 22 通过 | 15 通过、6 差异、1 待判定 | 22 通过 | 15 通过、6 差异、1 待判定 |
| 扩展契约与状态检查 | 62 个观察步骤 | 65 个观察步骤 | 62 个观察步骤 | 65 个观察步骤 |
| 私有创建、请求体和错误边界 | 29 个观察步骤 | 29 个观察步骤 | 未执行此补充组 | 未执行此补充组 |
| Git 读、克隆、推送、写后检查及清理 | 5 个观察步骤 | 5 个观察步骤 | 5 个观察步骤 | 5 个观察步骤 |

本地扩展测试多出 3 步，是在 SDK 分支/标签创建失败后，调用本地自定义入口以继续检查存储行为。它们不能算 SDK 通过。

扩展 JSON 的 `ok` 表示“观察函数执行完毕”，例如收到 HTTP 400 也可能是 `ok: true`。应阅读 `data.status`、内容、异常及连续状态，不能把该字段计为兼容性通过率。

仓库已有测试运行结果：`poetry run pytest -q`，**28 passed in 4.93s**。现有测试主要覆盖 Web 托管、静态资源和会话，不覆盖本文的存储与 SDK 契约问题；全部通过并不与本文发现矛盾。

### 夹具结果需要人工校正的地方

1. `AUTH.INVALID` 本地返回 401，正确拒绝无效身份；差异在于错误位于 `detail`，而夹具只认顶层 `error`。不能解释为“无效 Token 登录成功”。
2. `REPO.MISSING_REVISION` 的 `/revision/...` 已正确返回 `RevisionNotFound` 和 `X-Error-Message`。夹具的安全头白名单丢弃了后者，断言也只认 JSON `error`，因此“没有错误信息”属于夹具误判。空响应体本身不妨碍 SDK 根据错误头识别版本缺失。
3. 文件 `/resolve/...` 缺失版本的处理是另一个入口，确实没有正确区分 `RevisionNotFound`，不能与上一项混为一谈。
4. `WRITE.ISOLATION` 待判定发生在 SDK 分支创建失败之后，后续向不存在的分支提交得到 500，是前置失败的连带结果。扩展测试通过本地入口成功建分支后，独立复现了下面 F02 的缓存和去重问题。
5. `REPO.LIST` 只验证样本能出现在列表，没有证明搜索条件有效；补充“不存在的搜索词”才暴露 F10。

## 3. 优先修复的问题

优先级定义：P0 涉及数据暴露、错误版本内容或意外写入；P1 阻断常见 SDK / Git 工作流；P2 是元数据及功能契约不完整。

| 编号 | 级别 | 问题 | 证据性质 |
| --- | --- | --- | --- |
| F01 | P0 | SDK 私有创建、可见性更新及 gated 设置成功但未生效 | 实测 + 源码 |
| F02 | P0 | 跨分支共享文件元数据，导致缓存返回错误内容、去重吞掉写入 | 两类仓库实测 + 源码 |
| F03 | P0 | 多文件提交失败后，已写入的部分文件仍可读取并进入后续提交 | 两类仓库实测 + 源码 |
| F04 | P0 | `create_pr=1` 被忽略，PR 内容直接进入 `main` | 两类仓库实测 + 源码 |
| F05 | P0 | `parentCommit` 未校验，过期父提交仍可写入 | 两类仓库实测 + 源码 |
| F06 | P1 | 分支、标签创建路径和请求体与 SDK 不一致 | 两类仓库实测 + 源码 |
| F07 | P1 | refs 等常用 SDK 原生接口缺失 | 部分实测 + 路由清点 |
| F08 | P1 | 提交历史返回结构无法被 SDK 解析 | 两类仓库实测 + 源码 |
| F09 | P1 | resolve 错误码不完整，SDK 将缺失文件误作本地缓存/网络问题 | 两类仓库实测 + 源码 |
| F10 | P1 | 搜索条件被忽略、官方排序值被拒绝、分页契约不足 | 实测 + 源码 |
| F11 | P1 | Git 模型推送 500；数据集标准 Git 路径不存在 | 两类仓库实测 + 源码 |
| F12 | P2 | 指定版本信息缺文件列表，扩展元数据字段不完整 | 实测 + 源码 |
| F13 | P1 | 同一提交在不同接口中被表示为不同 SHA；标签 HEAD 返回标签名 | 实测 + 源码 |
| F14 | P2 | NDJSON 编码和请求体验证偏离官方 | 实测 + 源码 |
| F15 | P2 | 仓库初始化 `files` 被忽略；其他创建选项没有明确能力边界 | 部分实测 + 源码 |
| F16 | P1 | 删除接口成功但底层对象残留，存储清理错误被吞掉 | 本隔离环境实测 + 源码 |

### F01：访问控制相关字段被静默忽略

**SDK 1.33.0 会把 `private=True` 转换为 `visibility: "private"`。** 本地创建仓库只接收 `private: bool = False`，更新设置也只识别 `private`；额外的 `visibility` 被 Pydantic 忽略。

实测：

- 官方 `create_repo(private=True)` 后 `private=true`，匿名读取仓库和文件均为 401。
- 本地同一 SDK 调用成功，实际 `private=false`，匿名读取文件得到 200 和完整内容。
- 本地 `update_repo_settings(private=True)` 成功后仍公开；直接发送旧字段 `{"private":true}` 则能变为私有，并拒绝匿名读取。问题是新契约没有被处理，不是所有私有权限检查都失效。
- `{"gated":"manual"}` 本地返回成功，查询仍 `gated=false`。源码明确没有持久化 gated；`{"gated":false}` 又因字段被定义为 `Optional[str]` 返回 422。

位置：[创建模型](../../src/kohakuhub/api/repo/routers/crud.py#L57)、[更新设置](../../src/kohakuhub/api/settings.py#L295)、[未实现 gated 的说明](../../src/kohakuhub/api/settings.py#L421)。证据：`*-model-edges.json` 中 `create_private_sdk`、`private_info`、`private_file_anon`；`*-extended.json` 中 `settings_private_sdk`、`private_after_sdk`、`gated_after_sdk`。

验收要求：创建和更新同时支持官方 `visibility` 与兼容旧字段；冲突输入明确报错；不支持的访问限制必须拒绝，不能返回成功。

### F02：文件元数据和去重没有版本维度

`File` 的查询和更新使用 `(repository, path)`，下载 ETag 也来自该行，而不是请求的 revision。

复现步骤与结果：

1. `main:fixture.txt = "main-original\n"`。
2. 创建分支，在分支将同一路径改为 `"branch-updated\n"`。
3. HTTP 原始下载仍能正确区分两个版本，但本地两个 HEAD 的 ETag 都变成分支内容的 `1d61267c...`。
4. 在同一新 SDK 缓存先下载 main，再下载分支：本地第二次返回 **main 的旧内容**；官方返回分支新内容。
5. 再向 main 上传分支的字节：本地返回成功和旧提交，main 仍是原内容；官方会更新 main。

这是已发生的错误内容读取和写入丢失，不能只通过改响应格式解决。历史 SHA 的 ETag 同样受到当前文件行污染。

位置：[去重与 File 更新](../../src/kohakuhub/api/commit/routers/operations.py#L121)、[HEAD 元数据](../../src/kohakuhub/api/files.py#L411)、[树元数据](../../src/kohakuhub/api/repo/routers/tree.py#L134)。证据：`main_head_after_branch`、`branch_head_after_branch`、`shared_cache_main`、`shared_cache_branch`、`main_upload_branch_bytes`、`main_after_upload_branch_bytes`。

验收要求：由不可变版本的对象内容产生 ETag；去重必须检查目标版本；同路径在 main、分支、标签和历史提交上的内容与 SDK 缓存互不污染。

### F03：失败提交没有回滚

发送一个 NDJSON 提交：第一项上传 `atomic-leak.txt`，第二项使用无效编码。两端都返回 400，但后续行为不同：

- 官方：第一项文件始终 404，执行下一次正常提交后仍 404。
- 本地：返回 400 后第一项已能以 200 下载；下一次正常提交后仍存在。

原因是逐项操作直接修改 LakeFS 的目标分支 staging 和 SQL `File`，没有先完整验证，也没有失败清理或隔离提交。LakeFS 的分支读取又能看到未提交的 staging。

位置：[NDJSON 解析及顺序执行](../../src/kohakuhub/api/commit/routers/operations.py#L708)、[文件先写入并更新数据库](../../src/kohakuhub/api/commit/routers/operations.py#L136)。证据：`commit_invalid_second_operation`、`after_failed_commit_read`、`next_successful_commit`、`after_next_commit_read`。

验收要求：一次 API commit 要么全部可见，要么完全不可见；失败请求不得污染后续提交。需要同时覆盖 LakeFS 与数据库状态。

### F04：创建 PR 会直接改主分支

SDK 发送 `POST .../commit/main?create_pr=1`。官方创建 PR，随后 `main/pr-only.txt` 为 404。本地忽略该参数，成功提交到 main，随后同一路径为 200；响应构造中的 `pullRequestUrl` 始终为 `None`。

位置：[提交路由及处理](../../src/kohakuhub/api/commit/routers/operations.py#L666)、[响应](../../src/kohakuhub/api/commit/routers/operations.py#L957)。证据：`create_pr` 请求 trace 和 `main_after_pr`。

验收要求：未实现 PR 前应明确拒绝该模式；不能把用户要求审核的写入当作直接发布。

### F05：父提交条件被忽略

SDK 将 `parent_commit` 放在 NDJSON header 的 `parentCommit`。使用已经过期的有效 SHA 测试，官方返回 **412 Precondition Failed** 且文件不存在；本地返回 200，文件已写入。这里只报告当前基准的实际 412，不假设所有官方版本都返回同一冲突状态码。

位置：[仅读取 summary / description 的 header 处理](../../src/kohakuhub/api/commit/routers/operations.py#L837)。证据：`parent_commit_stale`、`stale_parent_file`。

验收要求：在提交生效前原子检查目标分支的父版本；条件不满足时无任何文件或元数据副作用。

### F06：分支与标签创建契约不一致

| 操作 | 官方 SDK 实际请求 | 本地实现 |
| --- | --- | --- |
| 创建分支 | `POST .../branch/{new_branch}`，JSON `{"startingPoint":"main"}` | `POST .../branch`，JSON `{"branch":"new_branch","revision":"main"}` |
| 创建标签 | `POST .../tag/{source_revision}`，JSON `{"tag":"v1","message":"..."}` | `POST .../tag`，JSON `{"tag":"v1","revision":"main","message":"..."}` |
| 删除分支、标签 | `DELETE .../branch/{name}`、`DELETE .../tag/{name}` | 已有对应入口，实测成功 |

SDK 创建分支和标签在本地均为 405。本地自定义入口能从 main 创建，但从提交 SHA 创建分支时先把 SHA 当分支名查询，随后错误消息被放进不合法的 HTTP 响应头，客户端得到 `RemoteProtocolError`。服务日志显示 `h11 ... Illegal header value`。组织成员的创建分支/标签还使用删除仓库权限检查，普通写成员可能被错误拒绝；该权限差异为静态发现，未操作真实官方组织验证。

位置：[分支](../../src/kohakuhub/api/branches.py#L35)、[标签](../../src/kohakuhub/api/branches.py#L185)、[错误头构造](../../src/kohakuhub/api/repo/utils/hf.py#L93)。证据：`create_branch_sdk`、`create_tag_sdk`、`branch_from_commit_native`。

### F07：常用原生入口缺失

以下入口在有效临时模型仓库上，官方返回 200，本地返回 404：

- `GET /api/{type}s/{repo_id}/refs`：`list_repo_refs` 所需。
- `GET /api/{type}s/{repo_id}/auth-check`：SDK 读取权限预检；`/auth-check/write` 也未发现路由。
- `GET /api/{type}s/{repo_id}/treesize/{revision}[/{path}]`。
- `GET /api/{type}s/{repo_id}/discussions`：讨论与 PR 管理入口。
- `GET /api/{type}s/{repo_id}/lfs-files`：LFS 清单；相关批量管理路由也未发现。

此外，SDK 的 `POST .../super-squash/{branch}` 未发现对应路由。本地有 `/api/repos/squash` 自定义功能，不能因此认为官方入口兼容。这项仅做静态对照，没有执行历史压缩。

证据：模型 `*-edges.json` 的 `api_*`，以及[完整路由矩阵](hf-compatibility-2026-11-15/api-route-inventory.csv)。`refs` 另在模型和数据集基础、扩展测试中复现。

### F08：提交历史不是 SDK 期望的格式

官方 `GET .../commits/main` 返回数组，条目包含 `authors:[{"user":"..."}]` 和 ISO 日期。本地返回 `{"commits":[...],"hasMore":...,"nextCursor":...}`，作者使用 `author` 字符串、日期使用 Unix 数字。`HfApi.list_repo_commits` 在本地直接抛 `TypeError: string indices must be integers`。

本地 JSON 游标也不能替代 SDK 使用的 `Link` 分页。即使只把最外层改为数组，作者和日期仍需一并对齐。

位置：[历史返回](../../src/kohakuhub/api/commit/routers/history.py#L29)。证据：`history_sdk`、模型 `*-edges.json` 的 `history_raw`。

### F09：错误语义在不同入口间不一致

- 有效仓库的缺失文件：官方 `404 + EntryNotFound`；本地 404、`detail.error`、没有 `X-Error-Code`，并把 LakeFS 内部 URL 和错误文本返回给客户端。
- resolve 缺失版本：官方 `RevisionNotFound`；本地把存储层异常统称文件不存在，仍缺类型头。
- `/revision/...` 缺失版本：本地错误头已经正确，见前述夹具误判说明。
- 删除后用 SDK 下载文件：官方 `RemoteEntryNotFoundError`；本地 `LocalEntryNotFoundError`，提示网络或缓存不可用，掩盖了真实原因。

位置：[统一捕获成 404 的 metadata 查询](../../src/kohakuhub/api/files.py#L374)、[外层 resolve](../../src/kohakuhub/main.py)。证据：`missing_file`、`missing_revision`、`deleted_file_sdk_download`、`missing_revision_error`。

验收要求：区分仓库、版本、文件、权限和存储故障；错误头保留 SDK 可识别类型；不要把所有后端异常压成 404。JSON 错误包络可以统一，但不能误把支持错误头的空体响应判为必然不兼容。

### F10：搜索、排序与分页

给当前命名空间传一个不可能匹配的 `search`：官方返回空数组，本地仍返回仓库。`sort=lastModified&direction=-1`：官方 200，本地 422，因为只允许 `recent|likes|downloads|trending`。

本地列表签名未声明 `search/filter/direction/full/cardData/config/expand` 等参数，多数参数被静默忽略；没有官方列表游标和 `Link` 续页。提交历史也使用自定义 JSON 游标。树接口已经内部遍历 LakeFS 分页并聚合，**没有发现“超过 1000 条一定丢失”的证据**；问题是未暴露同等的客户端分页方式，且本轮未做大规模压力验证。

位置：[列表参数](../../src/kohakuhub/api/repo/routers/info.py#L411)、[树分页实现](../../src/kohakuhub/api/repo/routers/tree.py#L52)。证据：`list_search_absent`、`list_sort_lastModified`。筛选、排序应按语义断言，不能仅验证返回值是数组。

### F11：Git 支持只有部分链路可用

| 操作 | 官方模型 / 数据集 | 本地模型 | 本地数据集 |
| --- | --- | --- | --- |
| `git ls-remote` | 成功 | 成功 | 标准 `/datasets/...git` 404 |
| `git clone --no-checkout` | 成功 | 成功；额外 `git show HEAD:README.md` 与 `git fsck --full` 验证通过 | 404 |
| 新分支 `git push` | 成功，API 能列出 `git-file.txt` | HTTP 500，分支不存在 | 404，分支不存在 |

模型推送根因：`get_user_from_git_auth` 是异步函数，路由调用未 `await`；权限检查读取 coroutine 的 `username` 时崩溃。即使修复这个问题，receive-pack 内部仍是 TODO，直接构造 `unpack ok / ok ref`，并未实际应用 pack 和引用更新，不能只修认证后就宣布可用。Git bridge 当前还只广告 main，构造的提交不带父历史；完整 Git 历史与分支语义尚未验收。

位置：[Git 路由](../../src/kohakuhub/api/git/routers/http.py#L100)、[未实现的 receive-pack](../../src/kohakuhub/api/git/utils/server.py#L353)、[提交没有 parents](../../src/kohakuhub/api/git/utils/lakefs_bridge.py#L149)。证据：四份 `*-git.json`。

### F12：指定版本与扩展元数据不完整

`repo_info()` 默认入口能拿到文件；`repo_info(revision="main")` 或指定 SHA 的入口返回 `files:[]`，缺少官方的 `siblings`。SDK 解析结果为 `siblings=None`。默认信息请求即使 `files_metadata=True`，普通文件也没有 `blobId`。

但 SDK 1.33.0 的 `list_repo_files` 使用树入口，本轮默认和指定版本均成功；`snapshot_download(allow_patterns="fixture.txt")` 也成功。不能推导为所有 SDK 文件列表或快照下载都失败。直接依赖 `repo_info.siblings` 的客户端则会受影响。

树与 paths-info 的 `expand=True` 未提供官方样本中的 `lastCommit` 等详情；LFS 树条目的顶层 `oid` 被设为内容 SHA-256，而官方顶层是 Git LFS 指针 blob 的 SHA-1，内容 SHA-256 位于 `lfs.oid`。`pointerSize` 固定为 134，也不是按实际指针计算。

位置：[指定版本](../../src/kohakuhub/api/files.py#L321)、[默认 siblings](../../src/kohakuhub/api/repo/routers/info.py#L180)、[树转换](../../src/kohakuhub/api/repo/routers/tree.py#L155)。证据：`info_default`、`info_main`、`info_commit`、`tree_expanded`、`paths_info_expanded`、`snapshot_download`。

### F13：提交标识不一致

同一 main，本地默认 repo info 把 LakeFS 64 位提交截为 40 位；revision、HEAD 和 commit 返回完整 64 位。标签 HEAD 的 `X-Repo-Commit` 直接返回 `audit-tag`，而官方返回目标提交 SHA。

本轮 LakeFS 能解析部分截断提交前缀，基础下载也成功；这不能证明这些标识可在所有 SDK、Git、缓存和版本操作中互换。应定义稳定的公开提交标识及映射，所有入口一致返回，标签先解析再输出。

位置：[硬截断](../../src/kohakuhub/api/repo/routers/info.py#L238)、[HEAD 分支查询失败后使用原始 revision](../../src/kohakuhub/api/files.py#L388)。证据：模型 `*-edges.json` 的 `sha_identity`、`tag_head`。

### F14：NDJSON 请求体验证不对齐

官方接受文件 `encoding="utf-8"` 或 `"base64"`。本地只接受 `startswith("base64")`：正确的 UTF-8 文件被 400 拒绝，非法 `base64-garbage` 反而 200。解析时未知 operation key 被静默丢弃，header 与各操作字段也没有完整的 schema 验证。

UTF-8 和非法编码已实测；未知操作行为是源码发现。修复时应完整校验再执行，和 F03 原子性一起处理，避免校验中途才发现错误。

位置：[编码检查](../../src/kohakuhub/api/commit/routers/operations.py#L89)、[operation 过滤](../../src/kohakuhub/api/commit/routers/operations.py#L731)。证据：模型 `*-edges.json` 的 `commit_encoding_utf-8`、`commit_encoding_base64-garbage`。

### F15：创建请求的扩展字段被忽略

`POST /api/repos/create` 附带 `visibility:"private"` 和初始 `files:[{path,content,encoding}]`：官方创建私有仓库并包含 README；本地创建公开空仓库。可见性影响归入 F01；初始化文件丢失是另一项功能差异。

本地创建 schema 只有 `type/name/organization/private/sdk`。官方契约和 SDK 还包含 `region/resourceGroupId`、Space 的硬件、环境变量、秘密、模板等选项。这些字段目前不被该 schema 处理；付费、算力和真实秘密未发送到官方测试，故只记录能力缺口，不声称已做运行验收。

重复创建也存在差异：官方 SDK `exist_ok=True` 成功；本地重复返回 400，SDK 抛 `BadRequestError`，没有进入其针对 409 的幂等处理。

位置：[创建 schema 和重复状态码](../../src/kohakuhub/api/repo/routers/crud.py#L57)。证据：`duplicate_create_exist_ok`、模型 `*-edges.json` 的 `create_initial_files`、`created_files`、`created_private`。

### F16：逻辑删除成功不代表存储清理完成

第一轮四个本地仓库经 API 删除后均为 404，但独立 S3 核查仍有 **57 个对象、44,086 字节**，含已删除仓库前缀。对一个本轮对象复现批量删除，MinIO 返回 `MissingContentMD5`。本地捕获该错误并返回已删除计数 0，外层继续删除 LakeFS 和数据库记录，API 最终仍成功。

这里存在两层问题：本环境 S3/MinIO 与当前 SDK 的批量删除请求不兼容；以及实现没有把清理失败暴露给调用者或留下可恢复状态。前者受存储版本和配置影响，**不能断言所有部署都必然残留**。也没有测试或推断官方立即物理回收的时限。

位置：[吞掉批量删除异常](../../src/kohakuhub/utils/s3.py#L599)、[仓库删除流程](../../src/kohakuhub/api/repo/routers/crud.py#L191)。证据：[storage-cleanup.json](hf-compatibility-2026-11-15/evidence/storage-cleanup.json)。后续测试同样使用隔离存储，最终通过移除本轮容器及其匿名卷回收，不涉及现有业务存储。

## 4. 请求体与参数对照速查

`{type}` 指 `model/dataset/space`，`{repo}` 指 `namespace/name`。

| 请求 | 官方/SDK 契约 | 当前本地行为 | 状态 |
| --- | --- | --- | --- |
| `POST /api/repos/create` | `name,organization,type,visibility,files,...`；兼容 `private` | 只处理少量旧字段；忽略 visibility/files | 不对齐 |
| 重复 create | 409 供 SDK `exist_ok` 处理 | 400 `RepoExists` | 不对齐 |
| `DELETE /api/repos/delete` | JSON `name,organization,type` | SDK 逻辑删除成功；物理清理另见 F16 | 部分可用 |
| `POST /api/repos/move` | JSON `fromRepo,toRepo,type` | 同名字段已有路由和实现 | 仅静态核对，未执行迁移 |
| `PUT .../settings` | `visibility`，gated 为 `"auto"/"manual"/false` | visibility 忽略；gated 字符串无效果、false 422 | 不对齐 |
| `POST .../branch/{new}` | JSON `startingPoint`；官方 schema 另有 emptyBranch/overwrite | 本地要求 branch/revision，且 new 不在路径 | 不对齐 |
| `POST .../tag/{source}` | JSON `tag,message` | source 要放在 body.revision，缺路径段 | 不对齐 |
| `POST .../preupload/{rev}` | JSON `files:[{path,size,sample}]` | 小文件和 LFS 模式协商可用；PR/版本去重边界有问题 | 部分可用 |
| LFS `objects/batch` | JSON `operation,transfers,objects:[{oid,size}],ref` | 本轮 1 KiB `.bin` 实际上传与下载成功 | 本样本通过 |
| `POST .../commit/{rev}` | `application/x-ndjson`；header 的 summary/description/parentCommit；query create_pr | 普通 base64 文件可用；parentCommit/create_pr 被忽略 | 部分且有 P0 风险 |
| commit file | `path,content,encoding`，encoding 精确为 utf-8/base64 | 不支持 utf-8，接受 base64 前缀变体 | 不对齐 |
| commit delete | `deletedFile`，value.path | 本轮 SDK 删除成功；错误类型不正确 | 部分可用 |
| `POST .../paths-info/{rev}` | **表单** `paths`（可重复）、`expand`，不是 JSON | 本地也用 Form，基础解析正确 | 基础通过；expand 不完整 |
| `GET .../tree/{rev}` | recursive/expand、目录/文件 Git 对象元数据及分页 | 递归路径可用；expand、OID 和分页契约有差异 | 部分可用 |
| `GET /api/models`、datasets | author/search/filter/sort/direction/limit/expand 等 | author/limit 与自定义 sort；其余大量被忽略 | 不对齐 |
| `GET .../revision/{rev}` | 与仓库信息一致的 siblings 和版本元数据 | files 空数组、没有 siblings | 不对齐 |
| `GET .../commits/{rev}` | 数组；authors/date；Link 分页 | 自定义包络、author、数字日期、JSON 游标 | 不对齐 |

## 5. 缺失能力的范围

对仓库兼容性应优先补齐 refs、标准分支/标签、auth-check、可靠提交、完整 repo info、历史、搜索与分页、标准 Git 路径。讨论/PR 和 gated 访问申请不是只增加一个列表接口就能完成，必须包含写入隔离、审批状态和权限。

官方还有以下产品域，在本地路由中未找到完整的同等官方入口：

- gated 的申请、接受、拒绝、授权及批量管理。
- 讨论/PR 的创建、评论、状态、编辑、合并等生命周期。
- 官方 LFS 文件清单、批量管理、历史压缩入口。
- Collections、Webhooks、Spaces runtime/硬件/秘密/暂停重启等。
- Inference Endpoints、Jobs、Buckets、Containers、企业资源组/SSO/账单等。

这些域的逐入口静态结果在 CSV 中。后几类不应自动成为本项目本期必须实现的要求，也没有执行涉及付费资源的操作。当前源码的 Dataset Viewer 有自己的服务模块，但没有用 `datasets`、`transformers`、`diffusers` 的多版本真实加载矩阵验证，不能用 Hub 存储接口通过代替生态验收。Xet 当前明确禁用，本轮验证的是 HTTP/LFS 回退路径。

## 6. 已通过的能力与未覆盖项

本轮确实通过：有效身份查询、无效身份的 401 拒绝、公开匿名读取、创建公开模型/数据集、小文件和 1 KiB LFS 文件 SDK 上传/下载、Unicode 路径、基础树与表单 paths-info、16 字节 Range、HEAD/SDK 元数据解析、单路径删除、API 逻辑删除和模型基础 Git 克隆。

尚未覆盖：Space 部署、跨组织真实权限矩阵、只读/细粒度 Token、完整 Git 历史与多分支 fetch、SSH、百 MB/GB 文件、multipart、断点恢复、并发负载、大规模列表、网络故障注入、PostgreSQL 配置、各主流消费库及 SDK 0.x/其他 1.x 版本。当前结果不应扩大为这些场景的通过声明。

## 7. 修复顺序与回归验收

1. 先修 F01–F05：访问限制、版本元数据、提交事务、PR 和父版本条件。不支持的语义先明确拒绝，阻止静默成功。
2. 对齐 F06–F11、F13：标准路由和请求体、refs、历史、错误类型、搜索排序、Git 与提交标识。
3. 补 F12、F14、F15：完整元数据、严格请求验证和初始化字段；处理 F16 的存储清理失败恢复。
4. 最后扩展 SDK 版本与消费库矩阵，以及大文件、并发、组织权限验收；将核心回归并入 CI。

每一项回归应验证最终状态、字节、版本和权限。HTTP 200、前端可操作或返回可解析 JSON 都不足以证明兼容。

## 8. 证据与复跑

- [机器可读汇总](hf-compatibility-2026-11-15/summary.json)
- [逐接口路由矩阵 CSV](hf-compatibility-2026-11-15/api-route-inventory.csv)
- [证据目录及复跑说明](hf-compatibility-2026-11-15/README.md)

证据去除了 Token、Cookie、签名查询串及无关身份资料；仅保留自建样本内容和必要的请求/响应信息。本轮共创建官方 8 个、本地 8 个临时仓库，最终独立查询全部为 404。本地物理残留问题单独记录于 F16。
