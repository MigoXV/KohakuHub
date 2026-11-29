# 配额接口

`router.py` 处理命名空间、仓库的配额协议和权限显示。存储计算与更新的唯一业务入口是 `kohakuhub.application.storage_accounting`，物理清理属于 `application.cleanup`，LFS 引用与原有保留工具属于 `application.lfs_gc`。

公开信息与私有明细分别鉴权。`no_access` 不能读取组织私有仓库明细或私有配额；成员管理权限由统一五档角色策略决定。

当前 main 的路径行是可重建投影，不能用它回答分支/历史版本摘要。存储不可读时不能把异常当成零用量写回。

删除逻辑仓库后，清理任务仍独立存在。管理端和 `poetry run kohaku-hub repair-storage` 可查看或重试；清理失败不等于物理对象已经删除。

完整接口以 `/openapi.json` 为准，架构见 [版本与提交](../../../../docs/architecture/versions.md)。
