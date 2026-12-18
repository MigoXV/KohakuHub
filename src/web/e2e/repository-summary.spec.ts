import { expect, repo, test } from "./fixtures";

test("model summary works across layouts and themes", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  await page.route("**/api/models/alice/demo/summary?*", (route) =>
    route.fulfill({
      json: {
        revision: "test-revision",
        safetensors: {
          total: 235146,
          parameters: { F32: 120000, BF16: 115146 },
        },
      },
    }),
  );
  await page.route("**/api/models/alice/demo/stats/recent?*", (route) =>
    route.fulfill({
      json: {
        period: { end: "2026-11-29" },
        stats: [
          { date: "2026-11-02", downloads: 8 },
          { date: "2026-11-29", downloads: 6 },
        ],
      },
    }),
  );
  await page.goto("/models/alice/demo");
  const weights = page.locator(".repo-weights");
  const trend = page.getByRole("region", { name: "近 30 天下载量" });
  await expect(weights.getByText("235.15K")).toBeVisible();
  await expect(weights.getByText("FP32")).toBeVisible();
  await expect(weights.getByText("BF16")).toBeVisible();
  await expect(weights.getByText("权重详情", { exact: true })).toHaveCount(0);
  await expect(trend.getByText("14", { exact: true })).toBeVisible();
  await trend.locator("summary").click();
  const plot = trend.locator(".mc-time-series");
  await expect(plot).toHaveAttribute("aria-label", /2026-10-31 至 2026-11-29/);
  const content = page.locator(".repo-reading-surface");
  expect((await weights.boundingBox())!.x).toBeGreaterThan(
    (await content.boundingBox())!.x,
  );
  expect(
    (await page.locator(".repo-model-sidebar").boundingBox())!.y,
  ).toBeCloseTo((await content.boundingBox())!.y, 0);

  if ((await page.locator("html").getAttribute("data-theme")) !== "abyssus") {
    await page.getByRole("button", { name: /点击切换到深色/ }).click();
  }
  await expect(page.locator("html")).toHaveAttribute("data-theme", "abyssus");
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await weights.boundingBox())!.y).toBeGreaterThan(
    (await content.boundingBox())!.y,
  );
  await expect(weights.getByText("BF16")).toBeVisible();
  await page.goto("/models/alice/demo?tab=metadata");
  await expect(page).toHaveURL(/\/models\/alice\/demo\?tab=metadata$/);
  await expect(weights.getByText("235.15K")).toBeVisible();
  await expect(weights.getByText("权重详情", { exact: true })).toHaveCount(0);
});

test("dataset metadata uses the version-wide size and keeps one download total", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  let storage;
  await page.route("**/api/datasets/alice/demo", (route) =>
    route.fulfill({ json: { ...repo, storage } }),
  );
  await page.route("**/api/datasets/alice/demo/readme?*", (route) =>
    route.fulfill({
      contentType: "text/plain",
      body:
        "---\nlicense: mit\n---\n# 数据说明\n\n" +
        "准备数据。\n\n".repeat(40) +
        "## 数据来源\n\n### 样本说明\n\n查看原始样本。\n",
    }),
  );
  await page.route("**/api/datasets/alice/demo/tree/v1?*", (route) =>
    route.fulfill({ json: [{ type: "file", path: "README.md", size: 64 }] }),
  );
  await page.route("**/api/datasets/alice/demo/summary?*", (route) => {
    const revision = new URL(route.request().url()).searchParams.get(
      "revision",
    );
    const release = revision === "v1";
    return route.fulfill({
      json: {
        revision: release ? "release-revision" : "test-revision",
        dataset_size_bytes: release ? 5242880 : 3145728,
        default_row_count: {
          subset: "default",
          split: "train",
          rows: release ? 63000 : 60000,
        },
      },
    });
  });
  const stats = "**/api/datasets/alice/demo/stats/recent?*";
  await page.route(stats, (route) =>
    route.fulfill({
      json: { period: { end: "2026-11-29" }, stats: [] },
    }),
  );
  const sidebar = page.locator(".dataset-overview-sidebar");
  await page.goto("/datasets/alice/demo");
  const outline = sidebar.getByRole("navigation", { name: "本页目录" });
  const section = outline.getByRole("link", { name: "数据来源", exact: true });
  await expect(section).toBeVisible();
  const anchor = await section.getAttribute("href");
  await section.click();
  await expect.poll(() => new URL(page.url()).hash).toBe(anchor);
  await expect(
    page.getByRole("heading", { name: "数据来源" }),
  ).toBeInViewport();
  await expect(sidebar.getByRole("region", { name: "仓库存储" })).toHaveCount(
    0,
  );

  authenticate();
  storage = {
    used_bytes: 4194304,
    effective_quota_bytes: 8000000,
    percentage_used: 52.4288,
    is_inheriting: true,
  };
  await page.reload();
  const details = sidebar.locator(".repo-details");
  await expect(details.getByRole("link", { name: /alice/ })).toHaveAttribute(
    "href",
    "/alice",
  );
  const quota = sidebar.getByRole("region", { name: "仓库存储" });
  await expect(quota.getByText("4.2 MB", { exact: true })).toBeVisible();
  await expect(quota.getByText("8.0 MB", { exact: true })).toBeVisible();
  await expect(quota.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "52.43",
  );
  await expect(quota.getByText("继承 alice 的配额")).toBeVisible();
  await expect(sidebar.locator(".repo-download-trend strong")).toHaveText("0");
  await page.goto("/datasets/alice/demo?tab=metadata");
  const metadata=page.locator(".repository-metadata");
  await expect(sidebar).toHaveCount(0);
  await expect(metadata.getByText("MIT License")).toBeVisible();
  await expect(metadata.getByText("许可证", { exact: true })).toHaveCount(1);
  await expect(metadata.getByText("test-re", { exact: true })).toBeVisible();
  await expect(outline).toHaveCount(0);
  await expect(metadata.getByText("60,000", { exact: true })).toBeVisible();
  await expect(metadata.getByText("行数 · default / train")).toBeVisible();
  await expect(metadata.getByText("数据集总大小")).toBeVisible();
  await expect(metadata.getByText("3 MiB")).toBeVisible();
  await expect(metadata.getByText("预览文件大小")).toHaveCount(0);
  await expect(metadata.getByText("存储用量", { exact: true })).toHaveCount(0);
  await expect(metadata.getByText("最近更新", { exact: true })).toHaveCount(0);
  await expect(metadata.getByText("下载量", { exact: true })).toHaveCount(0);
  await page.goto("/datasets/alice/demo?tab=metadata&revision=v1");
  await expect(metadata.getByText("5 MiB")).toBeVisible();
  await expect(metadata.getByText("63,000", { exact: true })).toBeVisible();
  await expect(metadata.getByText("3 MiB")).toHaveCount(0);
  await expect(metadata.getByText("release", { exact: true })).toBeVisible();
  await expect(metadata.getByText("test-re", { exact: true })).toHaveCount(0);
  await page.route(stats, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/datasets/alice/demo");
  await expect(sidebar.locator(".repo-download-trend strong")).toHaveText("—");
  await expect(
    sidebar.locator(".repo-download-trend .mc-time-series"),
  ).toHaveCount(0);
});

test("repository headers share circular author avatars and deduplicated metadata tags", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const image = {
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12"/></svg>',
  };
  let type = "user";
  await page.route("**/api/users/alice/type?*", (route) =>
    route.fulfill({ json: { type } }),
  );
  await page.route("**/api/users/alice/avatar", (route) =>
    route.fulfill(image),
  );
  await page.route("**/api/organizations/alice/avatar", (route) =>
    route.fulfill({ status: 404, body: "" }),
  );
  await page.route("**/api/models/alice/demo", (route) =>
    route.fulfill({
      json: {
        ...repo,
        tags: ["image-classification", "transformers", "vision", "license:mit"],
        siblings: [...repo.siblings, { rfilename: "weights.safetensors" }],
      },
    }),
  );
  await page.route("**/resolve/main/README.md", (route) =>
    route.fulfill({
      contentType: "text/plain",
      body: "---\npipeline_tag: image-classification\nlibrary_name: transformers\ntags: [vision]\n---\n# Demo",
    }),
  );
  await page.route("**/api/datasets/alice/demo/readme?*", (route) =>
    route.fulfill({
      contentType: "text/plain",
      body: "---\ntask_categories: [audio-classification]\ntags: [audio-classification, speech]\n---\n# Dataset",
    }),
  );

  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/models/alice/demo");
  const avatars = page.locator(
    ".repo-heading-owner .repo-avatar, .repo-author .repo-avatar",
  );
  const heading = page.getByRole("heading", { level: 1, name: "alice / demo" });
  await expect(heading.getByRole("link", { name: "alice" })).toHaveAttribute(
    "href",
    "/alice",
  );
  await expect(page.getByRole("navigation", { name: "仓库位置" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "复制仓库 ID" })).toBeVisible();
  await expect(heading).toHaveCSS("font-size", "28px");
  await expect(avatars.locator("img:not([hidden])")).toHaveCount(1);
  await expect(avatars.first()).toHaveCSS("border-radius", "50%");
  await page.getByRole("link", { name: "元数据", exact: true }).click();
  const tags = page.locator(".repository-metadata");
  for (const tag of [
    "图像分类",
    "Transformers",
    "Safetensors",
    "MIT License",
    "vision",
  ]) {
    await expect(tags.getByText(tag, { exact: true })).toHaveCount(1);
  }
  await expect(page.locator(".repo-tabs [aria-current]")).toHaveText("元数据");
  const model = await page.locator(".repo-page").boundingBox();
  const modelReading = await page
    .locator(".repo-reading-surface")
    .boundingBox();
  await expect(page.locator(".repo-sidebar")).toHaveCount(0);
  expect(modelReading!.width).toBe(1248);
  expect(model!.width).toBe(1312);

  type = "org";
  await page.goto("/datasets/alice/demo");
  await expect(heading.getByRole("link", { name: "alice" })).toHaveAttribute(
    "href",
    "/organizations/alice",
  );
  await expect(page.getByRole("navigation", { name: "仓库位置" })).toHaveCount(
    0,
  );
  await expect(page.locator(".repo-author")).toHaveAttribute(
    "href",
    "/organizations/alice",
  );
  await expect(avatars.first()).toHaveText("A");
  await expect(avatars.last()).toHaveText("A");
  await expect(avatars.locator("img")).toHaveCount(0);
  await page.getByRole("link", { name: "元数据", exact: true }).click();
  await expect(
    tags.getByText("audio-classification", { exact: true }),
  ).toHaveCount(1);
  await expect(tags.getByText("speech", { exact: true })).toBeVisible();
  await expect(page.locator(".repo-tabs [aria-current]")).toHaveText("元数据");
  const dataset = await page.locator(".repo-page").boundingBox();
  const datasetReading = await page
    .locator(".repo-reading-surface")
    .boundingBox();
  await expect(page.locator(".repo-sidebar")).toHaveCount(0);
  expect(dataset!.width).toBe(model!.width);
  expect(dataset!.x).toBe(model!.x);
  expect(datasetReading!.x).toBe(modelReading!.x);
  expect(datasetReading!.width).toBe(modelReading!.width);

  await page.setViewportSize({ width: 320, height: 740 });
  await expect(tags.getByText("speech", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
