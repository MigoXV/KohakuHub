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
        library_name: type === "model" ? "transformers" : undefined,
      },
    })),
  ]),
);
const readme = `---\nlicense: apache-2.0\nlanguage: en\nlibrary_name: transformers\npipeline_tag: text-generation\n---\n# 模型概览\n\nKohaku-7B 是面向研究与创意探索的社区语言模型。\n\n## 模型详情\n\n| 架构 | Transformer |\n| --- | --- |\n| 参数量 | 70 亿 |\n\n## 快速开始\n\n使用 Transformers 加载模型。\n\n\`\`\`python\nfrom transformers import AutoModelForCausalLM\nmodel = AutoModelForCausalLM.from_pretrained(\n    "kohaku/Kohaku-7B"\n)\n\`\`\`\n\n## 预期用途\n\n研究、实验与开放协作。\n`;
const organization = {
  name: "KohakuLab",
  fullname: "KohakuLab",
  description: "开放研究与协作。",
  bio: "开放研究与协作。",
  created_at: "2025-03-01T08:00:00Z",
  website: "",
  avatarUrl: "/api/organizations/KohakuLab/avatar",
  numModels: 3,
  numDatasets: 3,
  numSpaces: 3,
  numUsers: 2,
  role: "admin",
  capabilities: { manage: true, resource_groups: false },
};
const members = [
  { username: "kohaku", user: "kohaku", fullname: "kohaku", role: "admin" },
  {
    username: "researcher",
    user: "researcher",
    fullname: "researcher",
    role: "read",
  },
];
const adminRepos = Object.values(designRepos)
  .flat()
  .map((item, i) => ({
    id: i + 1,
    full_id: item.id,
    name: item.name,
    repo_type: item.repo_type,
    namespace: item.namespace,
    private: item.private,
    used_bytes: item.usedStorage,
    created_at: item.created_at,
    quota_bytes: null,
    percentage_used: null,
  }))
  .reverse();
export const designTokens = [
  { id: 1, name: "本地开发", created_at: "2026-10-18T10:30:00Z" },
];
const datasetFiles = [
  { type: "file", path: "train.csv", size: 125_000, oid: "csv" },
  { type: "file", path: "validation.parquet", size: 23_440, oid: "parquet" },
];
const previewRows = [
  {
    text: "An open sample for machine learning research.",
    label: "research",
    source: "社区",
  },
  {
    text: "Sharing models and datasets with everyone.",
    label: "open-source",
    source: "kohakuhub",
  },
  {
    text: "A reproducible example for dataset exploration.",
    label: "example",
    source: "示例",
  },
];
const datasetRoot = "/api/datasets/kohaku/Kohaku-Corpus";
const commits = [
  "补充图像与音频的配对样本",
  "更新数据集说明",
  "调整标签映射",
  "补全数据来源字段",
  "增加样本",
  "更新许可文件",
  "创建数据集仓库",
].map((title, i) => ({
  id: [
    "a1b2c3d",
    "e4f5a6b",
    "c8214ae",
    "9aa1e82",
    "76ab8c8",
    "ee370d1",
    "09ef1ba",
  ][i],
  title,
  author: i === 2 ? "researcher" : "kohaku",
  date: 1792319400 - 86400 * i,
}));
const train = {
  path: "data/train.parquet",
  format: "parquet",
  size: 31200000,
  directory: false,
};
const fields = ["image", "audio", "text", "label", "source"];
const frequencies = [
  ["example", 18],
  ["research", 8],
  ["open-source", 6],
  ["evaluation", 2],
];
export function designFixture(
  url: URL,
  method: string,
  authenticated = true,
  body?: { query?: string },
  thumbnails: string[] = [],
) {
  const path = url.pathname;
  if (path.startsWith("/api/discovery/")) {
    const model = path.endsWith("models");
    const tasks = model
      ? ["text-generation", "feature-extraction", "image-classification"]
      : [
          "text-classification",
          "image-classification",
          "automatic-speech-recognition",
        ];
    const formats = model
      ? ["transformers", "pytorch", "transformers"]
      : ["Parquet", "JSONL", "WAV"];
    const format = model ? "library" : "format";
    const options = (values: string[]) =>
      [...new Set(values)].map((value) => ({
        value,
        count: values.filter((x) => x === value).length,
      }));
    const items = designRepos[model ? "model" : "dataset"].map((r, i) => ({
      id: r.id,
      private: false,
      updated_at: r.lastModified,
      likes: r.likes,
      downloads: r.downloads,
      size: model ? [7e9, 385e6, 840e6][i] : [34, 5200, 420][i],
      metadata: {
        task: [tasks[i]],
        [format]: [formats[i]],
        language: ["zh", "en"],
      },
    }));
    return {
      json: {
        items,
        total: items.length,
        size_range: {
          min: Math.min(...items.map((item) => item.size)),
          max: Math.max(...items.map((item) => item.size)),
        },
        page: 1,
        page_size: 24,
        facets: {
          task: options(tasks),
          [format]: options(formats),
          license: options(["apache-2.0", "mit", "mit"]),
        },
      },
    };
  }
  if (path.endsWith("/stats/recent"))
    return {
      json: {
        period: { end: "2026-10-20" },
        stats: [{ date: "2026-10-19", downloads: 8642 }],
      },
    };
  if (path.endsWith("/summary"))
    return {
      json: path.startsWith("/api/models/")
        ? {
            revision: "a1b2c3d",
            safetensors: { total: 7e9, parameters: { BF16: 7e9 } },
          }
        : {
            revision: "a1b2c3d",
            dataset_size_bytes: 31200000,
            default_row_count: { rows: 34, subset: "default", split: "train" },
          },
    };
  if (path === datasetRoot + "/commits/main")
    return { json: { commits, hasMore: false } };
  if (path === datasetRoot + "/commit/a1b2c3d")
    return {
      json: {
        ...commits[0],
        message: "调整标签映射",
        commit_id: "a1b2c3d",
        parent_commit: "b9e266a",
      },
    };
  if (path === datasetRoot + "/commit/a1b2c3d/diff")
    return {
      json: {
        files: [
          {
            path: "labels.json",
            type: "changed",
            size: 103,
            diff: '--- a/labels.json\n+++ b/labels.json\n@@ -1,5 +1,6 @@\n {\n   "0": "example",\n   "1": "research",\n-  "2": "other"\n+  "2": "evaluation",\n+  "3": "open-source"\n }',
          },
        ],
      },
    };
  if (path === "/api/dataset-viewer/kohaku/Kohaku-Corpus/statistics")
    return {
      json: {
        row_count: 34,
        partial: false,
        columns: Object.fromEntries(
          fields.map((key, i) => [
            key,
            {
              type: ["image", "audio", "string", "ClassLabel", "string"][i],
              missing: i < 2 ? 30 : 0,
              kind:
                i === 3
                  ? "classes"
                  : i === 2 || i === 4
                    ? "lengths"
                    : "unavailable",
              sortable: i > 1,
              ...(i === 3 ? { frequencies, unique: 4 } : {}),
            },
          ]),
        ),
      },
    };
  if (path.endsWith("/avatar")) return { status: 404, body: "" };
  if (path === "/api/auth/tokens" && method === "GET")
    return { json: { tokens: designTokens } };
  if (path === "/api/auth/me")
    return authenticated
      ? { json: designUser }
      : { status: 401, json: { detail: "请先登录" } };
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
  if (path === datasetRoot + "/readme")
    return {
      body: "---\nlicense: apache-2.0\ntask_categories: [text-classification]\n---\n# 数据集说明\n\nKohaku-Corpus 包含配对的图像、音频与中英文描述，用于文本分类和多模态检索。\n\n## 快速开始\n\n```python\nfrom datasets import load_dataset\nsamples = load_dataset('kohaku/Kohaku-Corpus', split='train')\n```",
      contentType: "text/plain",
    };
  if (path.startsWith("/spaces/kohaku/") && path.endsWith("/README.md"))
    return {
      body: "# 应用说明\n\n用于比较文本检索与图像检索结果。\n\n## 本地运行\n\n```bash\npython app.py\n```",
      contentType: "text/plain",
    };
  if (path.includes("/resolve/"))
    return {
      body: path.endsWith(".md")
        ? readme
        : '{ "model_type": "llama", "hidden_size": 4096 }',
      contentType: "text/plain",
    };
  if (path === "/api/datasets/kohaku/Kohaku-Corpus/tree/main")
    return {
      json: [
        "data",
        "README.md",
        "labels.json",
        "preview.tar",
        ".gitattributes",
      ].map((path, i) => ({
        path,
        type: i === 0 ? "directory" : "file",
        size: [0, 4200, 1200, 2670000, 1550][i],
        lastCommit: commits[i],
      })),
    };
  if (path === "/api/dataset-viewer/kohaku/Kohaku-Corpus/files")
    return {
      json: {
        commit: "a1b2c3d",
        suggested_file: train,
        preview_files: [train],
        preview_subsets: [
          { name: "default", splits: [{ name: "train", files: [train.path] }] },
        ],
        next_cursor: null,
        files: datasetFiles.map(({ path, size }) => ({
          path,
          size,
          directory: false,
          format: path.split(".").at(-1),
        })),
      },
    };
  if (path === "/api/dataset-viewer/kohaku/Kohaku-Corpus/rows")
    return {
      json: body?.query
        ? {
            rows: frequencies,
            columns: ["label", "total"],
            column_count: 2,
            total_rows: 4,
            sample_rows: 34,
            has_more: false,
          }
        : {
            rows: Array.from({ length: 34 }, (_, i) =>
              i < 4
                ? [
                    thumbnails[i] || null,
                    { type: "audio", deferred: true },
                    [
                      "一只猫端坐在石板上。",
                      "木桌上放着一杯咖啡。",
                      "一只山雀站在树枝上。",
                      "一辆自行车停靠墙旁。",
                    ][i],
                    "example",
                    "示例",
                  ]
                : [null, null, ...Object.values(previewRows[(i - 4) % 3])],
            ),
            columns: fields,
            column_count: 5,
            total_rows: 34,
            has_more: false,
            sample_rows: 34,
            format: "parquet",
          },
    };
  if (path.startsWith("/api/models/kohaku/Kohaku-7B/commit/")) {
    if (path.endsWith("/diff"))
      return {
        json: {
          files: [
            {
              path: "README.md",
              type: "modified",
              is_lfs: false,
              diff: "--- a/README.md\n+++ b/README.md\n@@ -1 +1,2 @@\n-# Kohaku\n+# Kohaku-7B\n+用于研究和实验。",
            },
          ],
        },
      };
    return {
      json: {
        commit_id: "a1b2c3d8a1b2c3d8",
        parent_commit: "b2c3d4e9",
        author: "kohaku",
        date: Date.parse("2026-10-18T10:30:00Z") / 1000,
        message: "更新模型说明",
        description: "补充研究与实验信息。",
      },
    };
  }
  if (path === "/api/models/kohaku/Kohaku-7B/commits/main")
    return { json: { commits, hasMore: false } };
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
  if (path === "/org") return { json: { organizations: [organization] } };
  if (path === "/api/organizations/KohakuLab/members") return { json: members };
  if (path === "/api/organizations/KohakuLab/overview")
    return { json: organization };
  if (path.startsWith("/org/KohakuLab")) return { json: organization };
  if (path === "/org/kohaku")
    return { status: 404, json: { detail: "组织不存在" } };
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
        repositories: adminRepos,
        total: adminRepos.length,
      },
    };
  const details =
    /^\/admin\/api\/repositories\/(\w+)\/kohaku\/([^/]+)(?:\/(.+))?$/.exec(
      path,
    );
  if (details) {
    const record = adminRepos.find(
      (r) =>
        r.repo_type === details[1] && r.name === decodeURIComponent(details[2]),
    );
    if (!record) return { status: 404, json: { detail: "未找到仓库" } };
    if (details[3] === "files")
      return {
        json: {
          files: [
            { path: "README.md", size: 2048, is_lfs: false, version_count: 1 },
            { path: "config.json", size: 768, is_lfs: false, version_count: 1 },
            {
              path: "model.safetensors",
              size: 2.35 * GB,
              is_lfs: true,
              version_count: 1,
            },
          ],
        },
      };
    if (details[3] === "storage-breakdown")
      return {
        json: {
          regular_files_size: 2816,
          lfs_files_size: 2.35 * GB,
          total_size: 2.35 * GB + 2816,
          lfs_object_count: 1,
          unique_lfs_objects: 1,
          deduplication_savings: 0,
        },
      };
    return {
      json: {
        ...record,
        file_count: 3,
        commit_count: 1,
        total_size: record.used_bytes,
      },
    };
  }
  if (path === "/admin/api/commits" && url.searchParams.has("repo_full_id"))
    return {
      json: {
        commits: [
          {
            commit_id: "a1b2c3d8a1b2c3d8",
            username: "kohaku",
            branch: "main",
            created_at: "2026-10-18T10:30:00Z",
            message: "更新模型说明",
          },
        ],
        total: 1,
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
          repositories: adminRepos
            .filter((item) => item.repo_type === "model")
            .map((item) => ({ ...item, owner_username: item.namespace })),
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
