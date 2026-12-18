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

test("资源目录的页头、标题和页脚使用同一条左边线", async ({ page, errors }) => {
  void errors;
  await page.goto("/datasets");
  const header = page.locator(".mi-topbar-inner");
  const toolbar = page.locator(".resource-directory-toolbar");
  const footer = page.locator(".paper-footer");
  await expect(toolbar).toBeVisible();
  for (const width of [320, 767, 768, 900, 1099, 1100, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const left = Math.max(width < 768 ? 20 : 32, (width - 1248) / 2);
    await expect(header).toHaveCSS("padding-left", left + "px");
    await expect(header).toHaveCSS("border-bottom-width", "0px");
    expect((await toolbar.boundingBox())!.x).toBe(left);
    expect((await footer.boundingBox())!.x).toBe(left);
  }
});

test("desktop discovery grid, metadata filters and pagination share the URL", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const requests: URLSearchParams[] = [];
  const longTask = "long-task-".repeat(9);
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
  const cards = page.locator(".repository-row");
  await expect(cards).toHaveCount(2);
  await page.mouse.move(0, 0);
  await expect(cards.first()).toHaveCSS("border", "1px solid rgb(39, 55, 70)");
  await expect(cards.first()).toHaveCSS("border-radius", "3px");
  await expect(cards.first()).toHaveCSS("box-shadow", "none");
  const name = cards.first().locator(".mi-card-title strong");
  const nameColor = await name.evaluate(
    (element) => getComputedStyle(element).color,
  );
  const textColor = await cards
    .first()
    .evaluate((element) => getComputedStyle(element).color);
  await cards.first().hover();
  await expect(cards.first()).toHaveCSS("border-color", "rgb(58, 82, 104)");
  await expect(cards.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(cards.first()).toHaveCSS("color", textColor);
  await expect(cards.first()).toHaveCSS("text-decoration-line", "none");
  await expect(name).toHaveCSS("color", nameColor);
  await expect(name).toHaveCSS("text-decoration-line", "none");
  await expect(cards.nth(1)).toHaveCSS("border-color", "rgb(39, 55, 70)");
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  expect(first!.y).toBe(second!.y);
  expect(second!.x - first!.x - first!.width).toBeCloseTo(16, 0);
  expect(second!.width).toBe(first!.width);
  expect(second!.height).toBe(first!.height);
  const [firstDetails, secondDetails] = await cards
    .locator(".mi-card-meta")
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().y));
  expect(firstDetails).toBe(secondDetails);
  const topic = cards.nth(1).locator(".repository-row-task");
  await expect(topic).toHaveAttribute("title", longTask);
  expect(await topic.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  await expect(cards.nth(1).locator("time")).toHaveCount(0);
  await expect(
    cards.nth(1).locator(".mi-card-meta"),
  ).not.toContainText("—");
  const counts = cards.nth(1).locator(".repository-row-downloads");
  await expect(counts).toHaveAttribute("title", "下载 9,876,543,210");
  const stats = await cards
    .locator(".mi-card-footer")
    .evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().bottom),
    );
  expect(stats[0]).toBeCloseTo(stats[1], 1);
  await page.getByRole("button", { name: "下一页" }).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(
    page.getByRole("link", { name: "alice/page-two" }),
  ).toBeVisible();
  const text = page.getByRole("checkbox", { name: /文本生成/ });
  await expect(text).toHaveClass(/mi-checkbox/);
  await text.click();
  await expect(page).toHaveURL(/task=text-generation$/);
  await expect(text).toBeChecked();
  await page.getByRole("checkbox", { name: /图像分类/ }).click();
  await expect(page).toHaveURL(
    /task=text-generation&task=image-classification$/,
  );
  const lower = page.getByRole("slider", { name: "参数量下限" });
  await expect(lower).toHaveCSS("width", "12px");
  await expect(lower).toHaveCSS("border-top-width", "1px");
  await expect(page.locator(".mi-range-rail").first()).toHaveCSS("height", "2px");
  await lower.press("ArrowRight");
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
  await expect(text).toBeChecked();
  await expect(
    page.getByRole("spinbutton", { name: "最少参数量", exact: true }),
  ).toHaveValue("1000000000");
  await page.getByRole("button", { name: "清除筛选" }).click();
  await expect(page).toHaveURL(/\/models$/);
  await page.goBack();
  await expect(text).toBeChecked();
});

test("发现页在单列、双列、三列间切换，个人仓库最多两列", async ({
  page,
  authenticate,
  errors,
}) => {
  authenticate();
  void errors;
  const items = Array.from({ length: 7 }, (_, i) => ({
    id: "alice/" + (i ? "demo-" + i : "long-name-".repeat(18)),
    private: i === 0,
    updated_at: "2026-10-01",
    likes: 0,
    downloads: 10,
    size: 7100,
    metadata: i === 1 ? { format: ["parquet"] } : {},
  }));
  await page.route("**/api/discovery/*", (route) =>
    route.fulfill({
      json: { items, total: 7, page: 1, page_size: 24, facets: {} },
    }),
  );
  await page.route("**/org/alice?*", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await page.route("**/api/models?*", (route) =>
    route.fulfill({ json: items }),
  );

  for (const path of ["/models", "/datasets", "/alice/models"]) {
    await page.goto(path);
    const grid = page.locator(".repository-rows").first();
    const links = grid.locator(".repository-row");
    await expect(links).toHaveCount(items.length);
    await expect(links.locator(".repo-avatar")).toHaveCount(
      path.startsWith("/alice") ? 0 : items.length,
    );
    await expect(links.first().getByText("私有")).toBeVisible();
    await expect(links.first().getByRole("link")).toHaveAttribute("title", items[0].id);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 767, 768, 1100, 1440, 1599, 1600, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const columns =
        width < 664 ? 1 : !path.startsWith("/alice") && (width >= 1296 || (width >= 1008 && width < 1100)) ? 3 : 2;
      await expect.poll(() => grid.evaluate((element) =>
        getComputedStyle(element).gridTemplateColumns.split(" ").length,
      )).toBe(columns);
      const rects = await links.evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, height } = node.getBoundingClientRect();
          const title = node.querySelector(".mi-card-title")!;
          return {
            x,
            y,
            height,
            titleHeight: title.getBoundingClientRect().height,
            overflow: node.scrollWidth > node.clientWidth + 1,
          };
        }),
      );
      expect(rects.filter((r) => r.y === rects[0].y)).toHaveLength(columns);
      expect(rects[columns].x).toBe(rects[0].x);
      expect(new Set(rects.map((r) => r.titleHeight))).toEqual(new Set([48]));
      expect(rects[0].height).toBe(rects[columns].height);
      expect(rects.some((r) => r.overflow)).toBe(false);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
  }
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
  const cards = page.locator(".repository-row");
  await expect(cards).toHaveCount(2);
  await page.mouse.move(0, 0);
  await expect(cards.first()).toHaveCSS(
    "border",
    "1px solid rgb(216, 220, 215)",
  );
  await expect(cards.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect((await cards.nth(0).boundingBox())?.x).toEqual(
    (await cards.nth(1).boundingBox())?.x,
  );
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const card = cards.first();
    const bounds = (await card.boundingBox())!;
    const secondBounds = (await cards.nth(1).boundingBox())!;
    expect(secondBounds.y - bounds.y - bounds.height).toBeCloseTo(12, 0);
    expect(secondBounds.height).toBeLessThan(bounds.height);
    const likes = (await card
      .locator(".mi-card-footer > .mi-icon-stat")
      .last()
      .boundingBox())!;
    const time = (await card.locator(".repository-row-time").boundingBox())!;
    expect(time.y).toBe(likes.y);
    expect(time.x - likes.x - likes.width).toBeGreaterThanOrEqual(15);
    expect(time.x + time.width).toBeLessThan(bounds.x + bounds.width);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole("button", { name: "筛选", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "数据集筛选" });
  await expect(dialog).toBeVisible();
  const audio = dialog.getByRole("checkbox", { name: /音频/ });
  await expect(audio).toHaveClass(/mi-checkbox/);
  await audio.press("Space");
  await expect(audio).toBeChecked();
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
          if (width < 1100) await page.getByRole("button",{name:"菜单"}).click();
          await page.getByRole("button", { name: "点击切换到" + target.slice(2,4) }).click();
          if (width < 1100) await page.keyboard.press("Escape");
        }
        const action = page.getByRole(href ? "link" : "button", {
          name: "新建" + title,
          exact: true,
        });
        await expect(action).toBeVisible();
        await expect(action).toHaveCSS("width", "120px");
        await expect(action).toHaveCSS("height", "36px");
        await expect(action).toHaveCSS("font-size", "13px");
        if (href) await expect(action).toHaveAttribute("href", href);
        const toolbar = page.locator(".resource-directory-toolbar");
        const [buttonBox, toolbarBox] = await Promise.all([
          action.boundingBox(),
          toolbar.boundingBox(),
        ]);
        expect(toolbarBox!.x).toBe(width === 1440 ? 96 : 20);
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
