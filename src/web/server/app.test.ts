import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createWebServer } from "./app.ts";

async function fixture(t: TestContext, directIngress = false) {
  const dist = await mkdtemp(join(tmpdir(), "kohaku-web-"));
  t.after(() => rm(dist, { recursive: true, force: true }));
  for (const dir of ["admin", "assets", "documentation"]) {
    await mkdir(join(dist, dir));
  }
  await writeFile(join(dist, "index.html"), "<title>Hub</title>");
  await writeFile(join(dist, "admin/index.html"), "<title>Admin</title>");
  await writeFile(join(dist, "assets/app-Hash123.js"), "console.log(1);");
  await writeFile(join(dist, "documentation/.manifest.json"), '["setup.md"]');
  await writeFile(join(dist, ".env"), "PRIVATE=fixture");

  let calls = 0;
  const streamClosed = Promise.withResolvers<void>();
  const upstream = createServer(async (request, response) => {
    calls++;
    if (request.url === "/api/live-stream") {
      response.write("first chunk");
      response.once("close", streamClosed.resolve);
      return;
    }
    if (request.url?.startsWith("/api/unavailable")) {
      response.writeHead(503).end("retry later");
      return;
    }
    if (request.url?.includes("/resolve/")) {
      if (request.headers.range) {
        response
          .writeHead(206, {
            ETag: '"abc"',
            "Content-Range": "bytes 1-2/4",
            "Accept-Ranges": "bytes",
            "Content-Length": 2,
            "X-Xet-Hash": "abc",
          })
          .end("bc");
      } else {
        response
          .writeHead(307, {
            Location: "https://storage.example.test/object?signature=preserved",
          })
          .end();
      }
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    response
      .writeHead(request.url?.includes("missing") ? 404 : 200, {
        "Content-Type": "application/json",
        "Set-Cookie": [
          "session_id=new; HttpOnly; Path=/",
          "option=second; Path=/",
        ],
      })
      .end(
        JSON.stringify({
          url: request.url,
          method: request.method,
          authorization: request.headers.authorization,
          cookie: request.headers.cookie,
          forwarded: request.headers["x-forwarded-for"],
          body: Buffer.concat(chunks).toString(),
        }),
      );
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  t.after(() => upstream.close());
  const address = upstream.address() as AddressInfo;
  const app = await createWebServer({
    dist,
    upstream: directIngress
      ? "http://127.0.0.1:1"
      : `http://127.0.0.1:${address.port}`,
    apiBase: "/alternate",
  });
  t.after(() => app.close());
  const origin = await app.listen({ host: "127.0.0.1", port: 0 });
  return {
    origin,
    app,
    upstream,
    calls: () => calls,
    dist,
    apiPort: address.port,
    streamClosed: streamClosed.promise,
  };
}

test("serves both SPA roots and preserves asset cache, ranges, and 404s", async (t) => {
  const { app, calls } = await fixture(t);
  for (const [url, title] of [
    ["/", "Hub"],
    ["/datasets/org/data/tree/main/README.md", "Hub"],
    ["/docs/setup", "Hub"],
    ["/admin", "Admin"],
    ["/admin/repositories", "Admin"],
  ]) {
    const response = await app.inject({
      url,
      headers: { accept: "text/html" },
    });
    assert.equal(response.statusCode, 200, url);
    assert.equal(response.body, `<title>${title}</title>`);
    assert.equal(response.headers["cache-control"], "no-cache");
  }
  const url = "/assets/app-Hash123.js";
  const asset = await app.inject(url);
  assert.equal(asset.statusCode, 200);
  assert.equal(
    asset.headers["cache-control"],
    "public, max-age=31536000, immutable",
  );
  assert.ok(asset.headers.etag);
  assert.equal(
    (
      await app.inject({
        url,
        headers: { "if-none-match": asset.headers.etag! },
      })
    ).statusCode,
    304,
  );
  assert.equal((await app.inject({ url, method: "HEAD" })).body, "");
  const partial = await app.inject({ url, headers: { range: "bytes=0-2" } });
  assert.equal(partial.statusCode, 206);
  assert.equal(partial.body, "con");
  assert.equal(
    (await app.inject("/documentation/.manifest.json")).body,
    '["setup.md"]',
  );
  for (const missing of [
    "/images/missing.svg",
    "/assets/missing.js",
    "/documentation/missing.md",
    "/admin/images/missing.svg",
    "/fonts/missing.woff2",
  ]) {
    assert.equal(
      (await app.inject({ url: missing, headers: { accept: "text/html" } }))
        .statusCode,
      404,
    );
  }
  assert.equal((await app.inject("/.env")).statusCode, 404);
  assert.equal((await app.inject("/healthz")).statusCode, 200);
  assert.equal(calls(), 0);
});

async function verifyProtocol(origin: string, calls: () => number) {
  for (const path of [
    "/api/missing",
    "/admin/api/missing",
    "/org/missing",
    "/reconstructions/missing",
    "/org/repo.git/missing",
    "/datasets/org/repo.git/missing",
    "/alternate/missing",
  ]) {
    const response = await fetch(origin + path, {
      headers: { Accept: "text/html" },
    });
    assert.equal(response.status, 404);
    assert.equal((await response.json()).url, path);
  }
  const query = "/api/datasets/org/data?filter=a%2Bb&filter=x%20y&blank=";
  const who = await fetch(origin + query, {
    headers: {
      Authorization: "Bearer fixture",
      Cookie: "session_id=original",
      "X-Forwarded-For": "203.0.113.10",
    },
  });
  assert.deepEqual(who.headers.getSetCookie(), [
    "session_id=new; HttpOnly; Path=/",
    "option=second; Path=/",
  ]);
  assert.deepEqual(await who.json(), {
    url: query,
    method: "GET",
    authorization: "Bearer fixture",
    cookie: "session_id=original",
    forwarded: "127.0.0.1",
    body: "",
  });
  for (const path of [
    "/org/repo/resolve/main/file",
    "/datasets/org/repo/resolve/main/file",
    "/buckets/org/repo/resolve/file",
  ]) {
    const redirect = await fetch(origin + path, {
      method: "HEAD",
      redirect: "manual",
    });
    assert.equal(redirect.status, 307);
    assert.equal(
      redirect.headers.get("location"),
      "https://storage.example.test/object?signature=preserved",
    );
    const range = await fetch(origin + path, {
      headers: { Range: "bytes=1-2" },
    });
    assert.equal(range.status, 206);
    assert.equal(range.headers.get("content-range"), "bytes 1-2/4");
    assert.equal(range.headers.get("x-xet-hash"), "abc");
    assert.equal(await range.text(), "bc");
  }
  const body = "x".repeat(2 * 1024 * 1024);
  const upload = await fetch(origin + "/org/repo.git/git-upload-pack", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/x-git-upload-pack-request" },
  });
  assert.equal((await upload.json()).body, body);
  const commitBody = '{"version":1}\n{"operation":"add"}\n';
  const commit = await fetch(origin + "/api/datasets/org/data/commit/main", {
    method: "POST",
    body: commitBody,
    headers: { "Content-Type": "application/x-ndjson" },
  });
  assert.equal((await commit.json()).body, commitBody);
  const batch = await fetch(
    origin + "/datasets/team/data.git/info/lfs/objects/batch",
    {
      method: "POST",
      headers: { "content-type": "application/vnd.git-lfs+json" },
      body: '{"operation":"download","objects":[]}',
    },
  );
  assert.equal(
    (await batch.json()).body,
    '{"operation":"download","objects":[]}',
  );
  const before = calls();
  const unavailable = await fetch(origin + "/api/unavailable");
  assert.equal(unavailable.status, 503);
  assert.equal(await unavailable.text(), "retry later");
  assert.equal(calls(), before + 1);
}

test("preserves protocol paths, auth headers, redirects, ranges, and large bodies", async (t) => {
  const { origin, calls } = await fixture(t);
  await verifyProtocol(origin, calls);
});

test(
  "nginx routes the same protocols directly and leaves SPA paths on Web",
  {
    skip: !process.env.KOHAKU_TEST_NGINX,
    timeout: 15000,
  },
  async (t) => {
    const { origin, calls, apiPort, streamClosed } = await fixture(t, true);
    const dir = await mkdtemp(join(tmpdir(), "kohaku-ingress-"));
    await mkdir(join(dir, "logs"));
    const user =
      process.getuid?.() === 0
        ? `user nobody ${execFileSync("id", ["-gn", "nobody"], { encoding: "utf8" }).trim()};`
        : "";
    const locations = execFileSync(
      process.execPath,
      ["server/nginx-ingress.ts"],
      {
        encoding: "utf8",
        env: { ...process.env, KOHAKU_HUB_API_BASE: "/alternate" },
      },
    );
    const listener = createServer();
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const port = (listener.address() as AddressInfo).port;
    await new Promise<void>((resolve) => listener.close(() => resolve()));
    await writeFile(
      join(dir, "nginx.conf"),
      `
    ${user}
    daemon off;
    master_process off;
    pid nginx.pid;
    error_log stderr error;
    events {}
    http {
      access_log off;
      client_body_temp_path client;
      proxy_temp_path proxy;
      fastcgi_temp_path fastcgi;
      uwsgi_temp_path uwsgi;
      scgi_temp_path scgi;
      upstream hub_api { server 127.0.0.1:${apiPort}; keepalive 8; }
      upstream hub_web { server ${new URL(origin).host}; keepalive 8; }
      server { listen 127.0.0.1:${port}; ${locations} }
    }
  `,
    );
    const args = ["-p", dir, "-e", "stderr", "-c", "nginx.conf"];
    const nginx = process.env.KOHAKU_TEST_NGINX!;
    execFileSync(nginx, [...args, "-t"]);
    const child = spawn(nginx, args, { stdio: "ignore" });
    const exited = once(child, "exit");
    t.after(async () => {
      child.kill();
      await exited;
      await rm(dir, { recursive: true, force: true });
    });
    const publicUrl = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 100 && !ready; attempt++) {
      try {
        ready = (await fetch(publicUrl + "/healthz")).ok;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
    assert.ok(ready);
    const page = await fetch(publicUrl + "/datasets/team/data", {
      headers: { Accept: "text/html" },
    });
    assert.equal(await page.text(), "<title>Hub</title>");
    await verifyProtocol(publicUrl, calls);
    const controller = new AbortController();
    const stream = await fetch(publicUrl + "/api/live-stream", {
      signal: controller.signal,
    });
    const first = await stream.body!.getReader().read();
    assert.equal(new TextDecoder().decode(first.value), "first chunk");
    controller.abort();
    await streamClosed;
  },
);

test("reports an upstream outage only on proxied routes and requires both build entries", async (t) => {
  const { app, origin, upstream, dist } = await fixture(t);
  await new Promise<void>((resolve) => upstream.close(() => resolve()));
  assert.equal((await fetch(origin + "/health")).status, 502);
  assert.equal((await app.inject("/healthz")).statusCode, 200);
  await rm(join(dist, "admin/index.html"));
  await assert.rejects(
    createWebServer({ dist, upstream: origin }),
    /Missing Web build entry: admin\/index.html/,
  );
});
