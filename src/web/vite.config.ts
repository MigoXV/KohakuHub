import { fileURLToPath, URL } from "node:url";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
import { backendRoutes } from "./server/routes";

const dependencies = Object.keys(
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"))
    .dependencies,
).filter((name) => name !== "fastify" && !name.startsWith("@fastify/"));

export default defineConfig({
  worker: { format: "es" },
  plugins: [
    react(),
    UnoCSS(),
    {
      name: "admin-entry",
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          if (
            /^\/admin(?:\/|$)/.test(request.url || "") &&
            !/^\/admin\/api(?:\/|$)/.test(request.url || "") &&
            request.headers.accept?.includes("text/html")
          )
            request.url = "/admin/index.html";
          next();
        });
      },
    },
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src/hub", import.meta.url)),
      "@admin": fileURLToPath(new URL("./src/admin", import.meta.url)),
      "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)),
    },
  },
  build: {
    outDir: "dist",
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      input: {
        hub: fileURLToPath(new URL("./index.html", import.meta.url)),
        admin: fileURLToPath(new URL("./admin/index.html", import.meta.url)),
      },
    },
  },
  optimizeDeps: {
    exclude: ["@eacsu/mina-charts/mermaid", "@eacsu/mina-charts/versions"],
    entries: ["index.html", "admin/index.html"],
    include: [
      ...dependencies,
      "react-dom/client",
      "dayjs/plugin/relativeTime",
      "highlight.js/lib/core",
      ...[
        "javascript",
        "typescript",
        "python",
        "java",
        "cpp",
        "csharp",
        "go",
        "rust",
        "php",
        "ruby",
        "swift",
        "kotlin",
        "shell",
        "bash",
        "json",
        "xml",
        "yaml",
        "markdown",
        "css",
        "sql",
      ].map((language) => `highlight.js/lib/languages/${language}`),
    ],
  },
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      backendRoutes(process.env.KOHAKU_HUB_API_BASE).map((route) => [
        route.source,
        {
          target:
            process.env.KOHAKU_WEB_API_UPSTREAM ?? "http://127.0.0.1:48888",
          changeOrigin: true,
        },
      ]),
    ),
  },
});
