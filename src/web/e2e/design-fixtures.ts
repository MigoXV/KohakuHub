import { fixture, repo, user } from "./fixtures.ts";

// Synthetic data transcribed from the supplied Figma, exclusively for UI capture.
export const designTime = new Date("2026-10-20T10:30:00Z");
const GB = 1_000_000_000;
export const designUser = {
  ...user,
  username: "kohaku",
  name: "kohaku",
  full_name: "Kohaku",
  email: "kohaku@example.com",
  bio: "构建开放模型与工具。",
  website: "https://kohaku.blue",
  created_at: "2025-01-15T08:00:00Z",
  private_used_bytes: 12 * GB,
  public_used_bytes: 24 * GB,
  private_quota_bytes: 50 * GB,
  public_quota_bytes: 100 * GB,
  social_media: { twitter_x: "", threads: "", github: "", huggingface: "" },
};
const names = {
  model: ["Kohaku-7B", "Kohaku-Embedding", "Kohaku-Vision"],
  dataset: ["Kohaku-Corpus", "Open-Images", "Research-Bench"],
  space: ["Kohaku-Demo", "Model-Explorer", "Dataset-Studio"],
};
const descriptions = [
  "用于研究与创意探索的开放语言模型。",
  "用于语义搜索与向量检索的文本嵌入模型。",
  "用于视觉识别与探索的图像表征模型。",
];
export const designRepos = Object.fromEntries(
  Object.entries(names).map(([type, items]) => [
    type,
    items.map((name, i) => ({
      ...repo,
      id: `kohaku/${name}`,
      name,
      author: "kohaku",
      namespace: "kohaku",
      repo_type: type,
      sha: "a1b2c3d",
      description: type === "model" ? descriptions[i] : "",
      downloads: [12480, 8240, 3610][i],
      likes: [128, 86, 42][i],
      pipeline_tag:
        type === "model"
          ? ["text-generation", "feature-extraction", "image-classification"][i]
          : undefined,
      tags:
        type === "model"
          ? ["PyTorch", "Safetensors"]
          : type === "dataset"
            ? ["text", "parquet"]
            : ["gradio"],
      lastModified: [
        "2026-10-18T10:30:00Z",
        "2026-10-16T10:30:00Z",
        "2026-10-13T10:30:00Z",
      ][i],
      created_at: "2026-10-18T10:30:00Z",
      usedStorage: 2.35 * GB,
      size: 2.35 * GB,
      cardData: {
        license: "apache-2.0",
        language: ["en"],
        library_name: "transformers",
      },
    })),
  ]),
);
const readme = `---\nlicense: apache-2.0\nlanguage: en\nlibrary_name: transformers\npipeline_tag: text-generation\n---\n# 模型概览\n\nKohaku-7B 是面向研究与创意探索的社区语言模型。\n\n## 模型详情\n\n| 架构 | Transformer |\n| --- | --- |\n| 参数量 | 70 亿 |\n\n## 快速开始\n\n使用 Transformers 加载模型。\n\n\`\`\`python\nfrom transformers import AutoModelForCausalLM\nmodel = AutoModelForCausalLM.from_pretrained(\n    "kohaku/Kohaku-7B"\n)\n\`\`\`\n\n## 预期用途\n\n研究、实验与开放协作。\n`;
const organization = {
  name: "KohakuLab",
  description: "开放研究与协作。",
  bio: "开放研究与协作。",
  created_at: "2025-03-01T08:00:00Z",
  member_count: 2,
  members: [
    { username: "kohaku", user: "kohaku", role: "admin" },
    { username: "researcher", user: "researcher", role: "member" },
  ],
};
export function designFixture(url: URL, method: string, authenticated = true) {
  const path = url.pathname;
  if (path.endsWith("/avatar")) return { status: 404, body: "" };
  if (path === "/api/auth/tokens" && method === "GET")
    return {
      json: [{ id: 1, name: "本地开发", created_at: "2026-10-18T10:30:00Z" }],
    };
  if (path === "/api/auth/me") return { json: designUser };
  if (path === "/api/whoami-v2")
    return {
      json: {
        id: 1,
        name: "kohaku",
        email: designUser.email,
        emailVerified: true,
        orgs: [{ name: "KohakuLab", role: "admin" }],
      },
    };
  const type = /^\/api\/(models|datasets|spaces)(?:\/|$)/
    .exec(path)?.[1]
    ?.replace(/s$/, "");
  if (type && path === `/api/${type}s`)
    return {
      json: designRepos[type].map((item) =>
        url.searchParams.get("sort") === "trending"
          ? {
              ...item,
              downloads: 12480,
              likes: 128,
              lastModified: designRepos.model[0].lastModified,
            }
          : item,
      ),
    };
  if (/^\/spaces\/([^/]+)\/\1\/resolve\//.test(path))
    return {
      body: "# 关于我\n\n专注开放模型、数据与工具的研究和协作。",
      contentType: "text/plain",
    };
  if (path.includes("/quota"))
    return {
      json: {
        ...fixture(path, method, true).json,
        ...designUser,
        can_see_private: true,
      },
    };
  if (path.includes("/organizations/KohakuLab/repos"))
    return {
      json: {
        models: designRepos.model,
        datasets: designRepos.dataset,
        spaces: designRepos.space,
      },
    };
  if (path.includes("/resolve/"))
    return {
      body: path.endsWith(".md")
        ? readme
        : '{ "model_type": "llama", "hidden_size": 4096 }',
      contentType: "text/plain",
    };
  if (type && new RegExp(`^/api/${type}s/kohaku/[^/]+$`).test(path))
    return {
      json:
        designRepos[type].find(
          (item) => item.name === decodeURIComponent(path.split("/").pop()!),
        ) || designRepos[type][0],
    };
  if (path.includes("/users/kohaku/repos"))
    return {
      json: {
        models: designRepos.model,
        datasets: designRepos.dataset,
        spaces: designRepos.space,
      },
    };
  if (path.includes("/users/kohaku/profile")) return { json: designUser };
  if (path.includes("/users/kohaku")) return { json: designUser };
  if (path.includes("/orgs"))
    return { json: { organizations: [{ ...organization, role: "admin" }] } };
  if (path === "/api/organizations") return { json: [organization] };
  if (path.includes("/organizations/KohakuLab")) return { json: organization };
  if (path.startsWith("/org/KohakuLab")) return { json: organization };
  if (path === "/admin/api/users")
    return {
      json: {
        users: [
          designUser,
          {
            ...designUser,
            id: 2,
            username: "researcher",
            email: "researcher@example.com",
          },
          {
            ...user,
            id: 3,
            username: "KohakuLab",
            email: "team@example.com",
            is_org: true,
            created_at: organization.created_at,
            public_quota_bytes: null,
            private_quota_bytes: null,
          },
        ],
        total: 3,
        limit: 100,
        offset: 0,
      },
    };
  if (path === "/admin/api/repositories")
    return {
      json: {
        repositories: Object.values(designRepos).flat().reverse(),
        total: 9,
      },
    };
  if (path === "/admin/api/storage/objects")
    return {
      json: {
        objects: [
          { key: "datasets/kohaku/data.parquet", size: 2.35 * GB },
          { key: "models/kohaku/config.json", size: 128 },
        ],
      },
    };
  if (path === "/admin/api/fallback-sources/cache/stats")
    return {
      json: { size: 0, maxsize: 1000, ttl_seconds: 3600, usage_percent: 0 },
    };
  if (path === "/admin/api/fallback-sources")
    return {
      json: [
        {
          id: 1,
          name: "Hugging Face",
          url: "https://huggingface.co",
          source_type: "huggingface",
          namespace: "",
          priority: 100,
          enabled: true,
          created_at: "2025-01-15T08:00:00Z",
        },
      ],
    };
  if (path === "/admin/api/database/tables")
    return {
      json: {
        tables: [
          { name: "users", row_count: 3 },
          { name: "repositories", row_count: 9 },
        ],
      },
    };
  if (path === "/admin/api/database/templates")
    return {
      json: {
        templates: [
          {
            name: "全部用户",
            description: "列出已注册用户。",
            sql: "SELECT * FROM users LIMIT 100;",
          },
        ],
      },
    };
  if (path === "/admin/api/database/query")
    return {
      json: {
        columns: ["username", "email"],
        rows: [{ username: "kohaku", email: designUser.email }],
        count: 1,
        truncated: false,
      },
    };
  if (path === "/admin/api/search")
    return {
      json: {
        results: {
          users: [designUser],
          repositories: designRepos.model,
          commits: [],
        },
        total: 4,
      },
    };
  if (
    path === "/api/fallback-sources" ||
    path === "/api/fallback-sources/available"
  )
    return { json: [{ name: "Hugging Face", url: "https://huggingface.co" }] };
  const normalized = path
    .replaceAll("/kohaku/", "/alice/")
    .replaceAll("/Kohaku-7B", "/demo")
    .replaceAll("/KohakuLab", "/team");
  return fixture(normalized, method, authenticated);
}
