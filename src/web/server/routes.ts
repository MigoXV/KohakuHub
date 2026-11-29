export function backendRoutes(apiBase = "/api") {
  const prefixes = [
    "/api",
    apiBase,
    "/admin/api",
    "/org",
    "/reconstructions",
    "/health",
    "/openapi.json",
  ];
  return [...new Set(prefixes.map((prefix) => prefix.replace(/\/+$/, "")))]
    .map((prefix) => {
      if (!prefix.startsWith("/")) {
        throw new Error("KOHAKU_HUB_API_BASE must be a non-root path");
      }
      return new RegExp(
        `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?]|$)`,
      );
    })
    .concat(
      /^\/(?:[^/]+s\/)?[^/]+\/[^/]+\.git(?:[/?]|$)/,
      /^\/(?:[^/]+s\/)?[^/]+\/[^/]+\/resolve(?:[/?]|$)/,
    );
}
