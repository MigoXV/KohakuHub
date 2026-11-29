---
title: Production Deployment
description: SSL, domain setup, external S3, security hardening
icon: i-carbon-cloud-upload
---

# Production Deployment

Deploy KohakuHub for production use.

## Component Versions

- **LakeFS ≥ v0.54.0** (released 2021-11-08). The bundled docker compose
  uses `treeverse/lakefs:latest` and is always compatible. If your
  production stack pins an older LakeFS image, upgrade before rolling out
  KohakuHub — the file-list `expand=true` endpoint depends on
  path-filtered `logCommits` (`objects=` / `prefixes=` / `limit=`)
  introduced in v0.54.0; pre-v0.54 servers silently drop those
  parameters and would surface wrong `lastCommit` metadata.

## SSL & Domain

When nginx terminates TLS, it can send the Hub API, Git/LFS, Xet and
`/resolve` requests straight to `hub-api`. Pages and assets go to Fastify.
Both services share one public origin, including the host used for session
cookies. The Web build generates the nginx locations from its own route table.

Generate the include from the Web release you are deploying. The example runs
on the Docker host and assumes nginx has the snippet directory mounted at the
same path and can reach both services on the Compose network.

```bash
mkdir -p /etc/nginx/kohakuhub
docker compose exec -T hub-web node dist-server/nginx-ingress.js \
  > /etc/nginx/kohakuhub/routes.conf.new &&
  mv /etc/nginx/kohakuhub/routes.conf.new /etc/nginx/kohakuhub/routes.conf
```

Add both upstreams inside nginx's `http` context and include the routes in the
TLS server. The include streams requests and responses, preserves the original
URI and signed redirects, and disables retries of uploads.

```nginx
upstream hub_web {
    server hub-web:8080;
    keepalive 64;
}
upstream hub_api {
    server hub-api:48888;
    keepalive 64;
}
server {
    listen 443 ssl;
    server_name hub.yourdomain.com;
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    include /etc/nginx/kohakuhub/routes.conf;
}
```

Configure `FORWARDED_ALLOW_IPS` on the API and `KOHAKU_WEB_TRUST_PROXY` on Web
with their trusted proxy peers. The edge writes the public host, scheme and
client IP. If another proxy terminates TLS, configure the trusted hop at that
boundary so HTTPS links and client addresses use the public values. Keep
`hub-api:48888` private.

Regenerate the include when upgrading Web or changing `KOHAKU_HUB_API_BASE`
(set it on both services). Run `nginx -t && nginx -s reload` in the nginx
environment, then check `/health`, `/healthz` and a dataset page through the public
host. To roll back the route split, send all paths to the original Fastify
upstream using the same streaming and forwarded-header settings.

**Update base URL:**
```yaml
KOHAKU_HUB_BASE_URL: https://hub.yourdomain.com
```

## External S3

**Cloudflare R2:**
```yaml
KOHAKU_HUB_S3_ENDPOINT: https://account.r2.cloudflarestorage.com
KOHAKU_HUB_S3_PUBLIC_ENDPOINT: https://pub.r2.dev
KOHAKU_HUB_S3_REGION: auto
KOHAKU_HUB_S3_SIGNATURE_VERSION: s3v4
```

**AWS S3:**
```yaml
KOHAKU_HUB_S3_ENDPOINT: https://s3.amazonaws.com
KOHAKU_HUB_S3_REGION: us-east-1
KOHAKU_HUB_S3_FORCE_PATH_STYLE: false
```

## Security

**Change all secrets:**
```bash
python scripts/generate_secret.py
# Update SESSION_SECRET, ADMIN_SECRET_TOKEN
```

**Change passwords:**
- PostgreSQL
- MinIO
- LakeFS

## Scaling

**Multi-worker:**
```yaml
command: uvicorn kohakuhub.main:app --workers 8
```

Database uses `db.atomic()` for safety.

## Backups

```bash
docker exec postgres pg_dump -U hub kohakuhub | gzip > backup.sql.gz
```

See [Security](./security.md) for hardening guide.
