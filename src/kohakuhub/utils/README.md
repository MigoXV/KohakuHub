# 基础设施工具

本目录保留 LakeFS/S3 客户端、日期、名称和平台通用工具，不定义成员角色或提交生命周期。

- `lakefs.py`：客户端取得、仓库存储名称和版本解析；内部提交临时分支不能作为公开版本读取。
- `s3.py`：对象存储与签名操作；批量删除发送兼容旧 MinIO 的 Content-MD5，失败向调用方报告。
- 身份角色规则位于 `domain/identity.py`。
- 组织与提交流程位于 `application/organizations.py`、`application/commits.py`。
- 配额、LFS 引用与仓库清理分别位于 `application/storage_accounting.py`、`application/lfs_gc.py`、`application/cleanup.py`。
- 不可变版本元数据和发布锁位于 `infrastructure/versions.py`、`infrastructure/write_guard.py`。

这些所有者是新增修改的入口；不要把业务规则重新放回通用 helper。详见 [架构入口](../../../docs/architecture/README.md)。
