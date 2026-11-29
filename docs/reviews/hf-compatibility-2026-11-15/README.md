# Hugging Face 兼容性审阅附件

主报告：[2026-11-15 兼容性审阅](../hf-compatibility-2026-11-15.md)。

## 文件说明

- `summary.json`：代码版本、环境、测试数量与基础夹具原始结论。
- `api-route-inventory.csv`：官方 OpenAPI 中全部 379 个 HTTP 方法的静态路由对照。匹配时统一参数名称，并展开模型、数据集和 Space 的泛型路由。存在对应路由不代表行为兼容；未匹配也不代表该产品域本期必须实现。
- `official-contract-snapshot.json`：与仓库相关的官方契约摘录及完整官方快照的 SHA-256。
- `evidence/*-fixture.json`：已有单服务夹具的四次原始结果，已脱敏。报告解释了错误信息断言的误判。
- `evidence/*-extended.json`：普通/LFS/Unicode 文件、分支和缓存隔离、版本条件、PR、设置、失败提交等连续观察。
- `evidence/*-edges.json`：私有创建、初始化文件、NDJSON 编码、错误头、缺失接口等补充观察，仅模型执行。
- `evidence/*-git.json`：模型与数据集 Git 读取、克隆、推送及写后检查。
- `evidence/clone-integrity.json`：模型克隆后的 `git show` 和完整对象检查。
- `evidence/storage-cleanup.json`：API 逻辑删除后，隔离 S3 的残留对象统计及批量删除错误。
- `evidence/cleanup-verification.json`：本轮临时仓库删除后的独立查询。
- `evidence/runtime-cleanup.json`：本轮隔离服务、存储容器及匿名卷的回收记录。
- `runners/`：本轮探针的便携版本。原始测试脚本从授权的本机配置读取凭据；便携版改为只读取环境变量，便于针对其他实例复跑。

JSON 中 `ok` 表示探针完成观察，不是兼容性结论；必须检查 HTTP 状态、异常类别、字节及连续步骤的状态。例如无效提交得到 HTTP 400 是预期结果，而其文件随后仍能下载才是缺陷。

## 复跑基础夹具

在 `/workspace/test-bridge/hf-mock` 使用 Poetry 环境。为目标服务设置 `HF_MOCK_TOKEN`，配置文件采用现有 `examples/config.json` 的结构，每次只有一个 `endpoint`。将 endpoint 改成要测的服务，分别运行模型与数据集。

```bash
poetry run hf-mock run /path/to/service-config.json --data-dir /path/to/new-run-directory
```

临时写入模式会在当前 Token 的账号或指定命名空间下创建唯一 `hf-mock-*` 仓库，结束时删除。使用有写权限的测试账号。已有仓库模式不执行写入闭环。

## 复跑扩展探针

仍在 hf-mock 的 Poetry 环境内执行；脚本依赖现有 `hf_mock.security` 和 `huggingface_hub`。本次基准 SDK 为 **1.33.0**。通过环境变量提供服务地址和 Token，避免把 Token 放在命令行或配置文件中。

```bash
export HF_AUDIT_ENDPOINT=http://127.0.0.1:39893
export HF_AUDIT_OUTPUT=/tmp/hf-audit-new-run
# 通过本地凭据管理方式设置 HF_AUDIT_TOKEN。

poetry run python /workspace/github/KohakuHub/docs/reviews/hf-compatibility-2026-11-15/runners/extended.py target model
poetry run python /workspace/github/KohakuHub/docs/reviews/hf-compatibility-2026-11-15/runners/extended.py target dataset
poetry run python /workspace/github/KohakuHub/docs/reviews/hf-compatibility-2026-11-15/runners/edges.py target model
poetry run python /workspace/github/KohakuHub/docs/reviews/hf-compatibility-2026-11-15/runners/git_probe.py target model
poetry run python /workspace/github/KohakuHub/docs/reviews/hf-compatibility-2026-11-15/runners/git_probe.py target dataset
```

测官方时将 endpoint 设为 `https://huggingface.co`，使用官方账号 Token，并将标签 `target` 改为 `official`。两种标签使用相同的 SDK 请求；`target` 额外尝试本地分支/标签入口，以便 SDK 不兼容时仍可观察底层状态。所有探针一次只测一个服务。

每次使用新的输出目录，避免旧缓存或 Git 克隆目录影响结果；也不要让多个运行共享同名输出文件。探针写入范围是随机命名的 `hf-audit-*` 临时仓库，内容只有合成文本与 1 KiB 二进制样本，不创建付费资源。

脚本在 `finally` 中尝试删除仓库。进程被强制终止或权限/网络变化仍可能使清理中断，应按记录中的仓库名核查。API 返回成功不能证明物理存储已经回收，F16 对此有单独证据。

原始证据均来自实际连接真实存储的源码环境，不使用替换 LakeFS 行为的 mock。目标现网地址和生产配置尚未提供，因此这些附件不能替代现网复测。
