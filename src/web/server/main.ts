import { fileURLToPath } from "node:url";
import { createWebServer } from "./app.ts";

const env = process.env;
const server = await createWebServer({
  dist: fileURLToPath(new URL("../dist/", import.meta.url)),
  upstream: env.KOHAKU_WEB_API_UPSTREAM ?? "http://127.0.0.1:48888",
  apiBase: env.KOHAKU_HUB_API_BASE,
  trustProxy: env.KOHAKU_WEB_TRUST_PROXY?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean),
  logging: true,
});

await server.listen({
  host: env.KOHAKU_WEB_HOST ?? "0.0.0.0",
  port: Number(env.KOHAKU_WEB_PORT ?? "8080"),
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void server.close().catch((error: unknown) => {
      server.log.error(error);
      process.exitCode = 1;
    });
  });
}
