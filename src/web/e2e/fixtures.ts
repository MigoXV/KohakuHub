import { test as base, expect } from "@playwright/test";

export const repo = {
  id: "alice/demo",
  author: "alice",
  name: "demo",
  sha: "test-revision",
  lastModified: "2026-10-01T00:00:00Z",
  private: false,
  downloads: 12,
  likes: 3,
  tags: [],
  siblings: [{ rfilename: "README.md" }, { rfilename: "config.json" }],
  cardData: { license: "mit", language: ["en"] },
  usedStorage: 256,
};
export const user = {
  id: 1,
  username: "alice",
  name: "alice",
  full_name: "Alice",
  email: "alice@example.com",
  email_verified: true,
  is_active: true,
  is_org: false,
  private_used_bytes: 0,
  public_used_bytes: 256,
  public_quota_bytes: 100000,
  private_quota_bytes: 100000,
};
const quota = {
  private: {
    used_bytes: 0,
    quota_bytes: 100000,
    available_bytes: 100000,
    percentage: 0,
  },
  public: {
    used_bytes: 256,
    quota_bytes: 100000,
    available_bytes: 99744,
    percentage: 0.256,
  },
};
const team = {
  name: "team",
  fullname: "team",
  description: "组织协作",
  bio: "",
  website: "",
  created_at: "2026-10-01T00:00:00Z",
  avatarUrl: "/api/organizations/team/avatar",
  numModels: 1,
  numDatasets: 0,
  numSpaces: 0,
  numUsers: 2,
  role: "admin",
  capabilities: { manage: true, resource_groups: false },
};
const teamMembers = [
  {
    user: "alice",
    username: "alice",
    fullname: "Alice",
    avatarUrl: "/api/users/alice/avatar",
    role: "admin",
  },
  {
    user: "bob",
    username: "bob",
    fullname: "Bob",
    avatarUrl: "/api/users/bob/avatar",
    role: "read",
  },
];
export function fixture(
  path: string,
  method: string,
  authenticated: boolean,
): { status?: number; json?: any; body?: string; contentType?: string } {
  if (path === "/api/auth/login") return { json: { message: "Logged in" } };
  if (path === "/api/auth/register") return { json: { message: "Registered" } };
  if (path === "/api/whoami-v2")
    return authenticated
      ? {
          json: {
            id: 1,
            name: "alice",
            email: "alice@example.com",
            emailVerified: true,
            orgs: [{ name: "team", role: "admin" }],
          },
        }
      : { status: 401, json: { detail: "Not authenticated" } };
  if (path === "/api/auth/me")
    return authenticated
      ? { json: user }
      : { status: 401, json: { detail: "Not authenticated" } };
  if (path === "/api/site-config")
    return {
      json: {
        site_name: "KohakuHub",
        invitation_only: false,
        require_email_verification: false,
      },
    };
  if (path.endsWith("/avatar")) return { status: 404, body: "" };
  if (path === "/api/auth/logout") return { json: { message: "Logged out" } };
  if (path === "/api/auth/tokens" && method === "GET")
    return { json: { tokens: [] } };
  if (path === "/api/repos/create")
    return { json: { url: "/models/alice/demo" } };
  if (path.includes("/commit/") && method === "POST")
    return {
      json: {
        commitOid: "saved",
        commitUrl: "/models/alice/demo/commit/saved",
      },
    };
  if (path.includes("/resolve/"))
    return {
      body: path.endsWith(".json") ? "{}" : "# Demo\n\nA test model.",
      contentType: "text/plain",
    };
  if (path === "/api/datasets/alice/demo/readme")
    return { body: "# Demo\n\nA test dataset.", contentType: "text/plain" };
  if (path.startsWith("/api/discovery/"))
    return {
      json: {
        items: [
          { ...repo, updated_at: repo.lastModified, size: null, metadata: {} },
        ],
        total: 1,
        page: 1,
        page_size: 24,
        facets: {},
        size_range: null,
      },
    };
  if (
    path === "/api/models" ||
    path === "/api/datasets" ||
    path === "/api/spaces"
  )
    return { json: [repo] };
  if (path.endsWith("/tree/main") || path.includes("/tree/main/"))
    return {
      json: [
        {
          type: "file",
          path: "README.md",
          size: 64,
          oid: "a",
          lastCommit: {
            id: "test-revision",
            title: "Initial commit",
            date: "2026-10-01T00:00:00Z",
          },
        },
        { type: "file", path: "config.json", size: 2, oid: "b" },
      ],
    };
  if (path.includes("/refs"))
    return {
      json: {
        branches: [
          {
            name: "main",
            ref: "refs/heads/main",
            targetCommit: "test-revision",
          },
        ],
        tags: [],
      },
    };
  if (path.includes("/commits/") || path === "/admin/api/commits")
    return {
      json: { commits: [], has_more: false, next_cursor: null, total: 0 },
    };
  if (path.includes("/likes/")) return { json: { liked: false, likes: 3 } };
  if (/^\/api\/(models|datasets|spaces)\/alice\/demo$/.test(path))
    return { json: repo };
  if (path.includes("/preview"))
    return {
      json: {
        columns: ["text"],
        data: [{ text: "hello" }],
        rows: [{ text: "hello" }],
        total_rows: 1,
        has_more: false,
        format: "jsonl",
      },
    };
  if (
    path.includes("/external-tokens") ||
    path.includes("/auth/tokens") ||
    path.includes("/ssh-keys")
  )
    return { json: [] };
  if (path.includes("/quota"))
    return {
      json: {
        ...quota,
        user_count: 1,
        org_count: 0,
        users: [{ ...user, ...quota }],
        organizations: [],
        users_over_quota: [],
        repos_over_quota: [],
        top_consumers: [],
        totals: { private_used: 0, public_used: 256 },
        system_storage: {
          private_used: 0,
          public_used: 256,
          lfs_used: 0,
          total_used: 256,
        },
        system_totals: { private_used: 0, public_used: 256 },
        user_stats: { total: 1 },
        org_stats: { total: 0 },
        summary: { users: 1, organizations: 0 },
      },
    };
  if (path === "/admin/api/stats/timeseries")
    return {
      json: {
        dates: ["2026-10-01"],
        users_by_day: {},
        repositories_by_day: {},
        commits_by_day: {},
      },
    };
  if (path === "/admin/api/stats/detailed")
    return {
      json: {
        users: { total: 1, active: 1, verified: 1 },
        organizations: { total: 0 },
        repositories: {
          total: 1,
          private: 0,
          public: 1,
          by_type: { model: 1 },
        },
        commits: { total: 1, top_contributors: [] },
        lfs: { total_objects: 0, total_size: 0 },
        storage: { private_used: 0, public_used: 256, total_used: 256 },
      },
    };
  if (path === "/admin/api/stats")
    return {
      json: {
        users: 1,
        organizations: 0,
        repositories: { total: 1, public: 1, private: 0 },
      },
    };
  if (path.includes("top-repositories") || path.endsWith("/stats/top-repos"))
    return { json: { top_repositories: [] } };
  if (path === "/admin/api/users")
    return { json: { users: [user], limit: 100, offset: 0 } };
  if (path === "/admin/api/repositories")
    return {
      json: {
        repositories: [
          {
            ...repo,
            repo_type: "model",
            namespace: "alice",
            name: "demo",
            size: 256,
            owner_id: user.id,
            owner_username: user.username,
          },
        ],
        total: 1,
      },
    };
  if (path.startsWith("/api/invitations/org/") && path.endsWith("/list"))
    return { json: { invitations: [] } };
  if (path === "/admin/api/invitations") return { json: { invitations: [] } };
  if (path.includes("/fallback-sources")) return { json: [] };
  if (path.includes("/storage/buckets"))
    return { json: { buckets: [{ name: "test-bucket" }] } };
  if (path.includes("/storage/objects"))
    return { json: { objects: [], common_prefixes: [], is_truncated: false } };
  if (path.includes("/database/tables")) return { json: { tables: [] } };
  if (
    path.includes("/database/templates") ||
    path.includes("/database/query-templates")
  )
    return { json: { templates: [] } };
  if (path === "/org") return { json: { organizations: [team] } };
  if (path === "/api/organizations/team/overview")
    return {
      json: authenticated
        ? team
        : {
            ...team,
            role: null,
            capabilities: { manage: false, resource_groups: false },
          },
    };
  if (path === "/api/organizations/team/members")
    return {
      json: authenticated
        ? teamMembers
        : teamMembers.map((member) => ({ ...member, role: null })),
    };
  if (path.endsWith("/orgs")) return { json: [] };
  if (path.includes("/users/alice/repos"))
    return { json: { models: [repo], datasets: [], spaces: [] } };
  if (path.includes("/users/alice")) return { json: user };
  if (path.includes("/organizations")) return { json: [] };
  return { json: {} };
}
export const test = base.extend<{ errors: string[]; authenticate: () => void }>(
  {
    errors: async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) =>
        errors.push(error.stack || error.message),
      );
      page.on("console", (message) => {
        if (
          message.type() === "error" &&
          /TypeError|ReferenceError|Failed to (load|fetch|save|update)/.test(
            message.text(),
          ) &&
          !message.text().startsWith("Failed to load resource")
        )
          errors.push(message.text());
      });
      await use(errors);
      await expect(
        page.getByText("Unexpected Application Error!", { exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "无法加载此页面", exact: true }),
      ).toHaveCount(0);
      expect(errors).toEqual([]);
    },
    authenticate: async ({ page }, use) => {
      let authenticated = false;
      await page.route("https://mcp.figma.com/**", (route) =>
        route.fulfill({ body: "" }),
      );
      await page.route(
        (url) =>
          /(?:^\/(?:api|admin\/api|org)(?:\/|$)|\/resolve\/)/.test(
            url.pathname,
          ),
        async (route) => {
          const request = route.request(),
            path = new URL(request.url()).pathname;
          if (path === "/api/auth/login") authenticated = true;
          if (path === "/api/auth/logout") authenticated = false;
          await route.fulfill(fixture(path, request.method(), authenticated));
        },
      );
      await use(() => {
        authenticated = true;
      });
    },
  },
);
export { expect };
