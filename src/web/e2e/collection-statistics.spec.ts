import { expect, test } from "./fixtures";

test("collection directory keeps card titles aligned and highlights only the border on hover", async ({
  page,
  errors,
}) => {
  void errors;
  const items = ["语音评测合集".repeat(12), "对话", "文本", "图像"].map(
    (title, index) => ({
      slug: "alice/set-" + index,
      title,
      owner: "alice",
      private: false,
      description: index < 2 ? "评测所用的模型和数据集" : "",
      itemCount: index,
    }),
  );
  await page.route("**/api/collections?*", (route) =>
    route.fulfill({ json: items }),
  );
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/collections");
  const cards = page.locator(".collection-directory .collection-card");
  await expect(cards).toHaveCount(items.length);
  await page.evaluate(() => document.fonts.ready);
  await expect(cards.first().getByRole("link")).toHaveAttribute("href", "/collections/alice/set-0");
  await expect(cards.first().locator(".mi-card-title")).toHaveAttribute(
    "title",
    "alice / "+items[0].title,
  );

  for (const [width, columns] of [
    [320, 1],
    [768, 2],
    [1099, 3],
    [1100, 3],
    [1620, 3],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => cards.first().evaluate((card) =>
      getComputedStyle(card.parentElement!).gridTemplateColumns.split(" ").length,
    )).toBe(columns);
    const bounds = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const card = node.getBoundingClientRect();
        const title = node.querySelector(".mi-card-title")!.getBoundingClientRect();
        const description = node.querySelector(".mi-card-description")?.getBoundingClientRect();
        return {
          y: card.y,
          titleHeight: title.height,
          descriptionOffset: description && description.y - card.y,
        };
      }),
    );
    expect(bounds.filter(({ y }) => y === bounds[0].y)).toHaveLength(columns);
    expect(bounds.every(({ titleHeight }) => titleHeight === 48)).toBe(true);
    expect(bounds[0].descriptionOffset).toBe(bounds[1].descriptionOffset);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
  }

  const card = cards.first();
  const title = card.locator(".mi-card-title");
  const color = await title.evaluate((node) => getComputedStyle(node).color);
  await expect(card).toHaveCSS("border", "1px solid rgb(39, 55, 70)");
  await expect(card).toHaveCSS("border-radius", "3px");
  await expect(card).toHaveCSS("box-shadow", "none");
  await card.hover();
  await expect(card).toHaveCSS("border-color", "rgb(58, 82, 104)");
  await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(card).toHaveCSS("text-decoration-line", "none");
  await expect(title).toHaveCSS("color", color);
  await expect(title).toHaveCSS("text-decoration-line", "none");
});

test("create a private collection from the directory and return to its resource list", async ({
  page,
  authenticate,
  errors,
}) => {
  authenticate();
  void errors;
  const c = {
    slug: "alice/voice",
    title: "对话评测",
    owner: "alice",
    private: true,
    description: "",
    canWrite: true,
    items: [] as Array<{
      _id: string;
      id: string;
      type: string;
      note?: { text: string };
      resource: {
        id: string;
        size: number;
        metadata?: Record<string, string[]>;
      };
    }>,
    itemCount: 0,
  };
  await page.route("**/api/collections?*", (r) => r.fulfill({ json: [] }));
  await page.route("**/api/collections", (r) => {
    expect(r.request().postDataJSON()).toMatchObject({
      title: c.title,
      private: true,
      namespace: "alice",
    });
    return r.fulfill({ json: c });
  });
  await page.route("**/api/collections/alice/voice", (r) =>
    r.fulfill({ json: c }),
  );
  await page.setViewportSize({ width: 1612, height: 900 });
  await page.goto("/collections");
  await expect(page.getByText("暂无合集。")).toBeVisible();
  const directory = page.getByRole("region", { name: "合集", exact: true });
  await expect(directory).toHaveCSS("max-width", "1312px");
  const desktop = await directory.boundingBox();
  expect(desktop?.width).toBe(1312);
  expect(desktop?.x).toBe(150);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(directory).toHaveCSS("padding-left", "20px");
  await expect(directory).toHaveCSS("padding-right", "20px");
  await page.getByRole("button", { name: "新建合集" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("名称").fill(c.title);
  await form.getByLabel("可见性").click();
  await page.getByRole("option", {name: "私有", exact: true}).click();
  await form.getByRole("button", { name: "创建合集" }).click();
  await expect(page.getByRole("heading", { name: c.title })).toBeVisible();
  await expect(page.getByRole("region", { name: c.title })).toHaveCSS(
    "padding-left",
    "20px",
  );
  await expect(page.getByText("尚未添加资源")).toBeVisible();

  c.items.push(
    {
      _id: "dataset",
      id: "alice/demo",
      type: "dataset",
      note: { text: "对话语料" },
      resource: {
        id: "alice/demo",
        size: 26,
        metadata: { format: ["parquet"] },
      },
    },
    {
      _id: "model",
      id: "alice/asr",
      type: "model",
      resource: { id: "alice/asr", size: 235146 },
    },
  );
  c.itemCount = c.items.length;
  await page.route(
    "**/api/collections/alice/voice/items/model",
    async (route) => {
      expect(route.request().postDataJSON()).toEqual({ position: 0 });
      c.items.reverse();
      await route.fulfill({ json: c });
    },
  );
  await page.reload();
  const grid = page.getByRole("list", { name: "合集资源" });
  const dataset = grid.getByRole("link", { name: "alice/demo" });
  await expect(dataset).toHaveAttribute("href", "/datasets/alice/demo");
  await expect(dataset).toHaveAccessibleDescription("对话语料");
  await expect(grid.getByRole("listitem").filter({has:page.getByRole("link",{name:"alice/demo"})})).toContainText("26 行");
  const cards = grid.locator(".mi-resource-card");
  expect((await cards.nth(0).boundingBox())?.x).toBe(
    (await cards.nth(1).boundingBox())?.x,
  );
  await page.setViewportSize({ width: 1612, height: 900 });
  expect((await cards.nth(0).boundingBox())?.y).toBe(
    (await cards.nth(1).boundingBox())?.y,
  );
  await grid.getByRole("button", { name: "alice/asr 的管理操作" }).click();
  await page.getByRole("menuitem", { name: "上移" }).click();
  await expect(cards.first().getByRole("link")).toHaveAttribute("href", "/models/alice/asr");
});

test("column sort cycles on the split and playback uses the original shard, row and column", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const api = "**/api/dataset-viewer/alice/demo";
  const files = ["a.parquet", "b.parquet"].map((path) => ({
    path,
    format: "parquet",
    size: 100,
  }));
  await page.route(api + "/files?*", (r) =>
    r.fulfill({
      json: {
        commit: "abc",
        preview_files: files,
        preview_subsets: [
          {
            name: "default",
            splits: [{ name: "train", files: files.map((f) => f.path) }],
          },
        ],
        suggested_file: files[0],
      },
    }),
  );
  const row = (n: number) => [
    n,
    { type: "audio", deferred: true, path: "clip.wav" },
    "friends",
  ];
  const cols = ["score", "sound", "relationship"];
  await page.route(api + "/rows", (r) =>
    r.fulfill({
      json: { rows: [row(30)], columns: cols, has_more: false, total_rows: 1 },
    }),
  );
  await page.route(api + "/statistics", (r) =>
    r.fulfill({
      json: {
        row_count: 2,
        partial: false,
        columns: {
          score: {
            type: "int64",
            kind: "numeric",
            sortable: true,
            bins: [1, 1],
            min: 5,
            max: 30,
            edges: [5, 17.5, 30],
          },
          sound: {
            type: "audio",
            kind: "unavailable",
            sortable: false,
            reason: "时长未提供",
          },
          relationship: {
            type: "string",
            kind: "classes",
            sortable: true,
            unique: 253,
            frequencies: [
              ["friends", 9],
              ["family", 3],
            ],
          },
        },
      },
    }),
  );
  await page.route(api + "/sorted-rows", (r) => {
    const body = r.request().postDataJSON();
    expect(body).toMatchObject({
      revision: "abc",
      subset: "default",
      split: "train",
      column: "score",
      offset: 0,
    });
    return r.fulfill({
      json: {
        rows: [row(body.direction === "asc" ? 5 : 30)],
        columns: cols,
        total_rows: 2,
        has_more: true,
        locations: [{ path: "b.parquet", row: 27, columns: [1, 0, 2] }],
      },
    });
  });
  let played = false;
  await page.route(api + "/audio/prepare", (r) => {
    expect(r.request().postDataJSON()).toMatchObject({
      path: "b.parquet",
      row: 27,
      column: 0,
      revision: "abc",
    });
    played = true;
    return r.fulfill({ status: 404, json: { error: "测试音频" } });
  });
  await page.goto("/datasets/alice/demo");
  await page.getByRole("button", { name: "列统计", exact: true }).click();
  const category = page.getByRole("columnheader", { name: "relationship" });
  await expect(category.getByText("253 类 · 前 2 类")).toBeVisible();
  const chart = category.getByRole("img", {
    name: "friends · 9 行，family · 3 行",
  });
  const first = await chart.locator('i[title="friends · 9 行"]').boundingBox();
  const second = await chart.locator('i[title="family · 3 行"]').boundingBox();
  expect(first!.width).toBe(second!.width);
  expect(first!.height).toBeGreaterThan(second!.height);
  const header = page.getByRole("columnheader", { name: "score" });
  await header.getByRole("button", { name: "score · 升序" }).click();
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await expect(
    page.getByRole("cell", { name: "5", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "播放音频，第 1 行，sound" }).click();
  await expect.poll(() => played).toBe(true);
  await header.getByRole("button", { name: "score · 降序" }).click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await header.getByRole("button", { name: "score · 原始顺序" }).click();
  await expect(
    header.getByRole("button", { name: "score · 升序" }),
  ).toBeEnabled();
});

test("合集表单在提交中阻止关闭，失败后保留输入并恢复焦点", async ({
  page, authenticate,
}) => {
  authenticate();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/collections?*", (r) => r.fulfill({ json: [] }));
  let release!: () => void;
  const respond = new Promise<void>((resolve) => { release = resolve; });
  let attempts = 0;
  await page.route("**/api/collections", async (r) => {
    attempts++;
    await respond;
    await r.fulfill({ status: 409, json: { detail: "名称已占用" } });
  });
  await page.goto("/collections");
  const trigger = page.getByRole("button", { name: "新建合集" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "新建合集" });
  await expect(dialog).toHaveCSS("border-radius", "12px");
  await expect(page.locator(".mi-modal-mask")).toHaveCSS("animation-name", "none");
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(288);
  await dialog.getByLabel("名称").fill("新名称");
  const submit = dialog.getByRole("button", { name: "创建合集" });
  await submit.click();
  await expect(submit).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.mouse.click(4, 4);
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog.getByText("名称已占用")).toBeVisible();
  await expect(dialog.getByLabel("名称")).toHaveValue("新名称");
  expect(attempts).toBe(1);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
