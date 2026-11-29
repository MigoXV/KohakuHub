---
title: 数据集查看器
description: 按仓库版本浏览数据文件、分页查看记录和运行只读 SQL
icon: i-carbon-data-table
---

# 数据集查看器

打开数据集仓库时，说明上方会自动展示首批数据。「子集」和「数据划分」来自当前版本 README 的数据集配置。未配置时，查看器可以识别文件或目录中常见的 `train`、`validation`、`test` 名称。概览按划分顺序翻页，可接续读取同一划分的分片。点击「完整查看器」或「数据预览」标签，可按目录浏览文件、以文件为单位执行只读 SQL，并切换分支或标签。打开版本时，查看器会先确定提交，随后在同一个提交上浏览目录、分页和查询。要读取分支的最新数据，点击「刷新版本」。

适合内联展示的 PNG、JPEG、GIF 和 WebP 会显示为缩略图。点击行号可打开行详情查看图片。

| 文件 | 用法 |
| --- | --- |
| CSV、TSV | 首行作为列名，按记录分页，支持带引号的多行字段 |
| JSONL、NDJSON | 每行读取一个 JSON 值，对象按字段展开 |
| JSON | 支持最多 8 MiB 的 JSON 对象或数组 |
| Parquet | 读取文件元数据和所需行组，显示总记录数 |
| TAR、TAR.GZ、TAR.BZ2、TAR.XZ | 浏览归档中的文件，预览支持格式且不超过 8 MiB 的成员 |

点击行号查看该行的字段，也可打开其中的图片和视频链接。宽表在预览区内横向滚动，每页显示 50 行，最多显示 100 列。文本过长时预览会截断。普通文本格式从文件开头扫描到请求的位置，单次最多从对象存储读取 32 MiB。浏览较深的数据时建议用 Parquet 或较小的分片。

## 播放音频

点击音频单元格中的播放按钮即可在该行播放和拖动进度。播放另一行时会停止当前音频，行详情也提供播放入口。支持常见音频链接、仓库内的音频文件，以及 Parquet 音频字段中的 `bytes` 与 `path`。表格预览对已识别的音频列只读取路径。播放时按当前提交读取音频，仓库内引用先按数据文件所在目录查找，再从仓库根目录查找。

浏览器按字节区间获取所选音频。独立文件可以直接播放。Parquet 内嵌音频首次点击时会按原编码提取到私有对象存储缓存，缓存保留约 24 小时，单条提取上限为 256 MiB。内嵌列的行组过大时，可使用较小的 Parquet 行组或在仓库内保存独立音频文件。具体格式能否播放取决于浏览器支持的编码。

## 使用 SQL

选中文件后切换至「SQL」。输入一条只读查询，表名是 `dataset`。

```sql
SELECT label, count(*) AS rows
FROM dataset
GROUP BY label
ORDER BY rows DESC;
```

SQL 使用当前文件的前 2,000 行，并显示实际参与查询的行数。运行时间上限 5 秒。聚合结果描述这批样本。归档请先预览成员，或将表格文件独立上传后查询。

## 仓库权限与接口

查看器沿用仓库读取权限。服务器根据仓库、提交和路径从配置的对象存储读取内容。浏览器通过同源 API 获取目录与行数据。

- `GET /api/dataset-viewer/{namespace}/{name}/files` 使用 `revision`、`folder`、`cursor` 列出当前目录。从根目录首次打开时，可传入 `auto_preview=true` 查找默认预览文件，并返回其所在目录。
- `POST /api/dataset-viewer/{namespace}/{name}/rows` 接收 `revision`、`path`、`offset`、`limit`，以及可选的 `member` 或 `query`。
- `POST /api/dataset-viewer/{namespace}/{name}/audio/prepare` 接收 `revision`、`path`、从零起算的文件内 `row`、`column`，以及可选的 `member`。准备中返回 `202` 和 `Retry-After`。就绪时返回可用于播放器的 `src`，同源媒体接口支持 `GET`、`HEAD` 和单区间 `Range`。
- 既有客户端可继续在行请求中附加 `audio: {row, column}`，使用当前页从零起算的行列位置获取最多 8 MiB 的音频字节。
- `KOHAKU_HUB_DISABLE_DATASET_VIEWER=true` 可关闭 Hub 的查看器接口。

独立 URL 预览适配器可由已有的独立集成自行挂载。Hub 的仓库查看器默认只挂载上述接口。

本功能继续使用 Kohaku Software License 1.0。参见[功能许可](/docs/non-commercial/licensing)。
