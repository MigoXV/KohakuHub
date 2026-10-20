import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";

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
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      [
        "/api",
        "/org/",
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
