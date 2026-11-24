import { fileURLToPath, URL } from "node:url";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";

const dependencies = Object.keys(
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"))
    .dependencies,
);

export default defineConfig({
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
      [
        "/api",
        "^/org(?:[/?]|$)",
        "/admin/api",
        "/health",
        "/openapi.json",
        "^/.*\\.git/",
        "^/(models|datasets|spaces)/.+/resolve/",
        "^/[^/]+/[^/]+/resolve/",
      ].map((path) => [
        path,
        { target: "http://127.0.0.1:48888", changeOrigin: true },
      ]),
    ),
  },
});
