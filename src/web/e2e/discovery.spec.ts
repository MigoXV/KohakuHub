import { expect, test } from "./fixtures";

test("the discovery search keeps its position as the result count loads and changes", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  for (const [kind, title] of [["models", "模型"], ["datasets", "数据集"]]) {
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**/api/discovery/${kind}*`, async (route) => {
      await pending;
      const filtered = new URL(route.request().url()).searchParams.has("search");
      await route.fulfill({
        json: {
          items: [],
          total: filtered ? 0 : 123456789,
          page: 1,
          page_size: 24,
          facets: {},
        },
      });
    });
    await page.goto(`/${kind}`);
    const search = page.getByRole("textbox", { name: `搜索${title}` });
    let before;
    try {
      await expect(search).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page.getByText(/个结果$/)).toHaveCount(0);
      before = await search.boundingBox();
    } finally {
      release();
    }
    await expect(page.getByText("123,456,789 个结果")).toBeVisible();
    expect(await search.boundingBox()).toEqual(before);
    await search.fill("no match");
    await expect(page.getByText("0 个结果", { exact: true })).toBeVisible();
    expect(await search.boundingBox()).toEqual(before);
  }
});

test("desktop discovery cards, metadata filters and pagination share the URL", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const requests: URLSearchParams[] = [];
  const longTask = "long-task-".repeat(9);
  const avatar = {
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12"/></svg>',
  };
  await page.route("**/api/users/alice/avatar", (route) => route.fulfill(avatar));
  await page.route("**/api/organizations/bob/avatar", (route) => route.fulfill(avatar));
  await page.route("**/api/discovery/models*", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    requests.push(query);
    const filters = query.getAll("task");
    const narrowed = query.has("min_size") || filters.length > 0;
    const id =
      query.get("page") === "2"
        ? "alice/page-two"
        : "alice/model-with-a-very-long-name-for-testing-its-two-line-card-layout";
    await route.fulfill({
      json: {
        items: [id, "bob/other-model"].map((id, index) => ({
          id,
          size: 8800000000,
          downloads: index === 0 ? 100 : 9876543210,
          likes: index === 0 ? 5 : 123456789,
          updated_at: index === 0 ? "2026-10-01" : null,
          metadata: { task: [index === 0 ? "text-generation" : longTask] },
          private: false,
        })),
        total: narrowed ? 2 : 26,
        page: query.get("page") === "2" ? 2 : 1,
        page_size: 24,
        facets: {
          task: [
            { value: "text-generation", count: 17 },
            { value: "image-classification", count: 10 },
          ],
        },
        size_range: { min: 300, max: 20000000000 },
      },
    });
  });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/models");
  const cards = page.locator(".discovery-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toHaveCSS("border-top-width", "1px");
  await expect(cards.first()).toHaveCSS("border-top-color", "rgb(39, 55, 70)");
  await expect(cards.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await cards.first().hover();
  await expect(cards.first()).toHaveCSS("border-top-color", "rgb(96, 125, 153)");
  await expect(cards.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(cards.nth(1)).toHaveCSS("border-top-color", "rgb(39, 55, 70)");
  await expect(cards.nth(0).locator(".repo-avatar img[data-ready=true]")).toHaveAttribute("src", "/api/users/alice/avatar");
  await expect(cards.nth(1).locator(".repo-avatar img[data-ready=true]")).toHaveAttribute("src", "/api/organizations/bob/avatar");

  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  expect(first?.y).toEqual(second?.y);
  expect(second?.x).toBeGreaterThan(first!.x);
  expect(first?.height).toBe(64);
  const topic = cards.nth(1).locator(".discovery-card-topic");
  await expect(topic).toHaveAttribute("title", longTask);
  expect(await topic.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  await expect(cards.nth(1).locator("time")).toHaveCount(0);
  for (const selector of [
    ".discovery-stat-downloads",
    ".discovery-stat-likes",
  ]) {
    const [firstInset, secondInset] = await cards.evaluateAll(
      (elements, sel) =>
        elements.map(
          (card) =>
            card.getBoundingClientRect().right -
            card.querySelector(sel)!.getBoundingClientRect().right,
        ),
      selector,
    );
    expect(firstInset).toBeCloseTo(secondInset, 1);
  }
  await page.getByRole("button", { name: "下一页" }).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(
    page.getByRole("link", { name: "alice/page-two" }),
  ).toBeVisible();
  const text = page.getByRole("button", { name: /文本生成/ });
  await expect(text).toHaveCSS("border-radius", "8px");
  await text.click();
  await expect(page).toHaveURL(/task=text-generation$/);
  await expect(text).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /图像分类/ }).click();
  await expect(page).toHaveURL(
    /task=text-generation&task=image-classification$/,
  );
  await page
    .getByRole("slider", { name: "最少参数量滑块" })
    .press("ArrowRight");
  await expect
    .poll(() => Number(requests.at(-1)?.get("min_size")))
    .toBeGreaterThan(300);
  await page
    .getByRole("spinbutton", { name: "最少参数量", exact: true })
    .fill("1000000000");
  await page
    .getByRole("spinbutton", { name: "最少参数量", exact: true })
    .press("Enter");
  await expect.poll(() => requests.at(-1)?.get("min_size")).toBe("1000000000");
  await page.reload();
  await expect(text).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("spinbutton", { name: "最少参数量", exact: true }),
  ).toHaveValue("1000000000");
  await page.getByRole("button", { name: "清除筛选" }).click();
  await expect(page).toHaveURL(/\/models$/);
  await page.goBack();
  await expect(text).toHaveAttribute("aria-pressed", "true");
});

test("mobile dataset filters are keyboard dismissible and show loading recovery", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  await page.setViewportSize({ width: 390, height: 844 });
  let failures = 0;
  await page.route("**/api/discovery/datasets*", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (!failures++) {
      await route.fulfill({ status: 503, json: {} });
      return;
    }
    const items = query.has("modality")
      ? []
      : ["alice/dataset", "bob/dataset"].map((id, index) => ({
          id,
          updated_at: "2026-10-01",
          downloads: 2,
          likes: 0,
          size: index === 0 ? 2711 : null,
          dataset_config: index === 0 ? "default" : null,
          metadata: index === 0 ? { format: ["parquet"] } : {},
        }));
    await route.fulfill({
      json: {
        items,
        total: items.length,
        page: 1,
        page_size: 24,
        facets: {
          modality: [{ value: "audio", count: 2 }],
          format: [{ value: "parquet", count: 2 }],
        },
        size_range: { min: 1, max: 2711 },
      },
    });
  });
  await page.goto("/datasets");
  await expect(page.getByRole("alert")).toContainText("加载数据集失败");
  await page.getByRole("button", { name: "重试" }).click();
  const cards = page.locator(".discovery-card");
  await expect(cards).toHaveCount(2);
  await page.mouse.move(0, 0);
  await expect(cards.first()).toHaveCSS("border-top-width", "1px");
  await expect(cards.first()).toHaveCSS("border-top-color", "rgb(216, 220, 215)");
  await expect(cards.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect((await cards.nth(0).boundingBox())?.x).toEqual(
    (await cards.nth(1).boundingBox())?.x,
  );
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const card = cards.first();
    const description = (await card
      .locator(".discovery-card-description")
      .boundingBox())!;
    const stats = (await card.locator(".discovery-card-stats").boundingBox())!;
    const bounds = (await card.boundingBox())!;
    const secondBounds = (await cards.nth(1).boundingBox())!;
    const secondStats = (await cards
      .nth(1)
      .locator(".discovery-card-stats")
      .boundingBox())!;
    expect(secondBounds.height).toBe(bounds.height);
    expect(secondStats.y - secondBounds.y).toBeCloseTo(stats.y - bounds.y, 0);
    expect(stats.y).toBeGreaterThanOrEqual(description.y + description.height);
    expect(stats.x).toBeGreaterThan(bounds.x);
    expect(bounds.x + bounds.width - stats.x - stats.width).toBeCloseTo(13, 0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole("button", { name: "筛选", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "数据集筛选" });
  await expect(dialog).toBeVisible();
  const audio = dialog.getByRole("button", { name: /音频/ });
  await expect(audio).toHaveCSS("border-radius", "8px");
  await audio.press("Enter");
  await expect(audio).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/modality=audio$/);
  await dialog.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "筛选 1" })).toBeFocused();
  await expect(page.getByText("没有符合条件的数据集")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("resource directories share the primary create action and bucket creation stays inline", async ({
  page,
  authenticate,
  errors,
}) => {
  authenticate();
  void errors;
  await page.route("**/api/buckets", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/collections?*", (route) => route.fulfill({ json: [] }));
  const bucket = { id: "alice/example", private: true, size: 0, totalFiles: 0 };
  let created = false;
  await page.route("**/api/buckets/alice/example", async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ private: true });
      created = true;
    }
    await route.fulfill({ json: bucket });
  });
  await page.route("**/api/buckets/alice/example/tree", (route) =>
    route.fulfill({ json: [] }),
  );

  const directories = [
    { path: "/models", title: "模型", href: "/new?type=model" },
    { path: "/datasets", title: "数据集", href: "/new?type=dataset" },
    { path: "/spaces", title: "应用空间", href: "/new?type=space" },
    { path: "/buckets", title: "存储桶" },
    { path: "/collections", title: "合集" },
  ];
  for (const theme of ["vallum", "abyssus"]) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      let actionStyle: Record<string, string> | undefined;
      let actionPosition: { x: number; y: number } | undefined;
      for (const { path, title, href } of directories) {
        await page.goto(path);
        if ((await page.locator("html").getAttribute("data-theme")) !== theme) {
          const target = theme === "abyssus" ? "苍渊深色主题" : "白垣浅色主题";
          await page.getByRole("button", { name: "切换" + target }).click();
        }
        const action = page.getByRole(href ? "link" : "button", {
          name: "新建" + title,
          exact: true,
        });
        await expect(action).toBeVisible();
        await expect(action).toHaveCSS("width", "112px");
        await expect(action).toHaveCSS("height", width === 1440 ? "40px" : "32px");
        await expect(action).toHaveCSS("font-size", "13px");
        if (href) await expect(action).toHaveAttribute("href", href);
        const toolbar = page.locator(".resource-directory-toolbar");
        const [buttonBox, toolbarBox] = await Promise.all([
          action.boundingBox(),
          toolbar.boundingBox(),
        ]);
        expect(buttonBox!.x + buttonBox!.width).toBeCloseTo(
          toolbarBox!.x + toolbarBox!.width,
          0,
        );
        expect(buttonBox!.y).toBeCloseTo(toolbarBox!.y, 0);
        actionPosition ??= { x: buttonBox!.x, y: buttonBox!.y };
        expect(buttonBox!.x).toBeCloseTo(actionPosition.x, 0);
        expect(buttonBox!.y).toBeCloseTo(actionPosition.y, 0);
        const style = await action.evaluate((node) => {
          const css = getComputedStyle(node);
          const {
            backgroundColor,
            color,
            borderRadius,
            paddingInline,
            fontFamily,
          } = css;
          return {
            backgroundColor,
            color,
            borderRadius,
            paddingInline,
            fontFamily,
          };
        });
        actionStyle ??= style;
        expect(style).toEqual(actionStyle);
      }
    }
  }

  await page.goto("/buckets");
  const empty = page
    .getByRole("status")
    .filter({ hasText: "这里还没有存储桶。" });
  await expect(empty).toHaveCSS("justify-content", "center");
  const create = page.getByRole("button", { name: "新建存储桶", exact: true });
  const name = page.getByLabel("桶名称");
  await create.press("Enter");
  await expect(name).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(name).toHaveCount(0);
  await expect(create).toBeVisible();
  await create.click();
  await name.fill("example");
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await expect(page).toHaveURL(/\/buckets\/alice\/example$/);
  await expect(page.getByText("这个目录还没有文件。")).toBeVisible();
  expect(created).toBe(true);
});
