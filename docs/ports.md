# 服务端口

| 端口 | 服务 |
| --- | --- |
| `28080` | Compose 默认公开入口，映射到 `hub-web:8080` |
| `8080` | Fastify，负责浏览器静态资源和协议转发 |
| `48888` | FastAPI，Compose 中通过内部网络访问 |
| `5173` | Vite 开发入口，提供用户界面和管理界面 |
| `28000` | 示例中的 lakeFS |
| `29001` | 示例中的 MinIO S3 访问端口 |
| `29000` | 示例中的 MinIO 管理控制台 |
| `25432` | 示例中的 PostgreSQL 宿主端口 |

浏览器、Hugging Face SDK 和 Git 使用公开入口。启用 HTTPS 时，外层代理将全部路径发送给 Fastify。

更多配置见 [部署手册](deployment.md)。
