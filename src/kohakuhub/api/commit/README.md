# 提交协议适配

`routers/operations.py` 接收 HF NDJSON，处理身份与参数、调用应用服务，再序列化提交结果。验证、临时分支、父版本条件、发布、投影与恢复属于 `kohakuhub.application.commits`。

- 完整请求通过校验后才开始写入隔离分支。
- `parentCommit` 过期返回 412；目标分支只接受原子发布。
- 普通文件使用 Git blob 摘要，LFS 使用内容 SHA-256；摘要按不可变版本缓存。
- 已发布内容与可重建索引分离，索引失败由操作账本恢复。
- `create_pr` 尚未实现，返回 501。
- `routers/history.py` 适配官方提交列表与详情；HTTP 标识通过版本适配器统一。

真实回归位于 `tests/test_storage_http.py` 与 `tests/test_storage_recovery.py`，使用独立 MinIO/LakeFS。详见 [版本与提交](../../../../docs/architecture/versions.md)。
