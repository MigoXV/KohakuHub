# 身份、组织和权限

领域所有者负责五档角色 `no_access/read/contributor/write/admin`。创建者自动成为 admin；不能移除或降级最后一名管理员。组织资料、成员和邀请由组织服务拥有，路由和前端使用同一能力结果。

read 可读组织私有仓库；contributor 可创建并修改自己创建的组织仓库；write 可写、删除和重命名组织仓库；admin 另可管理组织。公开仓库遵循公开读取政策。Token 权限不能扩大成员本身的权限。

保留 User/is_org 和现有 ID；成员角色迁移 visitor→read、member→write、super-admin→admin。仓库创建者是独立事实，不以组织 namespace owner 代替。组织仓库的 owner 是组织，created_by 是创建者；删除创建者不能删除共享仓库。017 迁移校正旧 owner 及其文件/提交投影。已有记录只从可信创建者字段回填，无法确定时不授予 contributor 写权。

官方 overview、members、member role 路由由 HF 适配器转换；旧 /org 管理入口使用同一服务。非空 Resource Groups、SSO/SCIM 不在本轮能力内，明确拒绝，不静默忽略。官方基准 eacsu 的成员变更只能操作配置的测试成员，保存并恢复角色及资源组，不改唯一管理账号。

验证覆盖角色矩阵、并发最后管理员保护、邀请过期/重复接受/撤销、成员退出和权限立即失效。后续引入 Resource Groups 时重新评审权限组合，不能在路由上追加零散特判。

实现入口：`domain/identity.py` 是角色唯一真源；`application/organizations.py` 拥有成员变更、最后管理员保护和空组织删除；`infrastructure/organizations.py` 拥有 SQLite/PostgreSQL 并发事务和预期约束错误转换。旧邀请流程保留在 `api/invitation/router.py` 的事务脚本中，复用角色策略，并在锁内重新校验与消费邀请；后续出现第二个邀请调用方时再抽出独立应用服务。

前端 `hub/features/organizations` 使用生成的 OpenAPI 类型，不重新推断管理权限；`capabilities.manage` 来自服务端。旧组织 URL 共用 `/organizations/:orgname/:tab?` 工作空间。
