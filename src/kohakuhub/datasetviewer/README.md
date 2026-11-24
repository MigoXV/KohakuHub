# 数据集查看器后端

KohakuHub 的 React 查看器按仓库版本读取数据，由 `api/datasetviewer/repository.py` 提供接口。它复用仓库读取权限和 LakeFS 版本解析，并按对象范围读取 S3 数据。`repository.py` 负责 CSV、TSV、JSONL、JSON、Parquet 和 TAR 的有界预览，以及基于行样本的只读查询。

`api/datasetviewer/router.py` 是供既有独立集成选择挂载的 URL 预览适配器，使用原有解析管线。Hub 的路由注册入口在 `api/router.py`。统一使用 Poetry 管理后端，构建与运行方式见[项目 README](../../../README.md)。

完整用法见[数据集查看器文档](../../../docs/non-commercial/dataset-viewer.md)。本模块与 HTTP 适配器沿用 [Kohaku Software License 1.0](LICENSE)。
