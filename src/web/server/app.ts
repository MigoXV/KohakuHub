import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import proxy from "@fastify/http-proxy";
import files from "@fastify/static";
import Fastify, { LogController, type FastifyReply } from "fastify";
import { backendRoutes } from "./routes.ts";

interface WebOptions {
  dist: string;
  upstream: string;
  apiBase?: string;
  trustProxy?: string[];
  logging?: boolean;
}

const staticDirectories = [
  "/assets/",
  "/images/",
  "/documentation/",
  "/admin/images/",
  "/fonts/",
];

export async function createWebServer(options: WebOptions) {
  const root = resolve(options.dist);
  const upstream = new URL(options.upstream);
  if (
    !["http:", "https:"].includes(upstream.protocol) ||
    upstream.username ||
    upstream.password ||
    upstream.pathname !== "/" ||
    upstream.search ||
    upstream.hash
  ) {
    throw new Error("KOHAKU_WEB_API_UPSTREAM must be an HTTP origin");
  }

  const assets = new Set<string>();
  async function indexAssets(directory: string, prefix: string) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const name = `${prefix}${entry.name}`;
      if (
        entry.name.startsWith(".") &&
        !(
          entry.name === ".manifest.json" && prefix.startsWith("documentation/")
        )
      ) {
        continue;
      }
      if (entry.isDirectory())
        await indexAssets(resolve(directory, entry.name), `${name}/`);
      else if (entry.isFile()) assets.add(name);
    }
  }
  await indexAssets(root, "");
  for (const entry of ["index.html", "admin/index.html"]) {
    if (!assets.has(entry))
      throw new Error(`Missing Web build entry: ${entry}`);
  }

  const backends = backendRoutes(options.apiBase);
  const app = Fastify({
    logger: options.logging ?? false,
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: options.trustProxy ?? false,
  });
  app.addHook("onResponse", async (request, reply) => {
    request.log.info(
      {
        method: request.method,
        status: reply.statusCode,
        ms: reply.elapsedTime,
      },
      "HTTP",
    );
  });
  app.get("/healthz", async () => ({ status: "ok" }));
  app.register(files, { root, serve: false });

  function sendFile(reply: FastifyReply, file: string) {
    if (file.endsWith(".html")) reply.header("Cache-Control", "no-cache");
    return reply.sendFile(
      file,
      file.startsWith("assets/")
        ? { maxAge: 31_536_000_000, immutable: true }
        : { cacheControl: false },
    );
  }

  app.register(proxy, {
    upstream: upstream.origin,
    internalRewriteLocationHeader: false,
    disableRequestLogging: true,
    retryMethods: [],
    replyOptions: {
      rewriteRequestHeaders(request, headers) {
        delete headers.forwarded;
        headers.host = request.host;
        headers["x-forwarded-host"] = request.host;
        headers["x-forwarded-for"] = request.ip;
        headers["x-forwarded-proto"] = request.protocol;
        headers["x-real-ip"] = request.ip;
        return headers;
      },
      onError(reply, { error }) {
        const status =
          "statusCode" in error && error.statusCode === 504 ? 504 : 502;
        reply.code(status).send({ detail: "KohakuHub API unavailable" });
      },
    },
    handler(request, reply, destination, proxyOptions) {
      const rawPath = request.url.split("?", 1)[0];
      let path: string;
      try {
        path = decodeURIComponent(rawPath);
      } catch {
        return reply.code(400).send({ detail: "Invalid request path" });
      }
      if (!path.startsWith("/") || path.startsWith("//")) {
        return reply.code(400).send({ detail: "Invalid request path" });
      }

      if (backends.some((pattern) => pattern.test(path))) {
        return reply.from(destination, proxyOptions);
      }

      if (request.method === "GET" || request.method === "HEAD") {
        const file = path.slice(1);
        if (assets.has(file)) return sendFile(reply, file);
        if (
          !staticDirectories.some(
            (prefix) => path.startsWith(prefix) || path === prefix.slice(0, -1),
          )
        ) {
          if (path === "/") return sendFile(reply, "index.html");
          if (path === "/admin" || path === "/admin/")
            return sendFile(reply, "admin/index.html");
          if (request.headers.accept?.includes("text/html")) {
            return sendFile(
              reply,
              path.startsWith("/admin/") ? "admin/index.html" : "index.html",
            );
          }
        }
      }
      return reply.code(404).send({ detail: "Endpoint not found" });
    },
  });
  return app;
}
