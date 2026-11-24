import { test, expect } from "./fixtures";

test("homepage, theme and navigation follow the Figma UI", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "探索 AI 资源" }),
  ).toBeVisible();
  const search = page.getByRole("searchbox", { name: "搜索资源" });
  await expect(search).toHaveCount(1);
  await expect(page.locator("header").getByRole("searchbox")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /搜索/ })).toHaveCount(0);
  await expect(page.locator("main a, .home-resource-row")).toHaveCount(0);
  await expect(
    page.locator("header").getByRole("link", { name: "社区" }),
  ).toHaveCount(0);
  const homeSearchBox = await search.boundingBox();
  const footer = page.getByRole("navigation", { name: "页脚导航" });
  await expect(footer.getByRole("link")).toHaveCount(2);
  await expect(footer.getByRole("link", { name: "GitHub" })).toBeVisible();
  await page.getByRole("button", { name: "切换苍渊深色主题" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await search.fill(" demo ");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/models\?focus=search&search=demo$/);
  await expect(
    page.getByRole("heading", { name: "模型", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "搜索模型" })).toHaveValue(
    "demo",
  );
  await expect(search).toBeVisible();
  expect(await search.boundingBox()).toEqual(homeSearchBox);
  await search.fill("alice");
  await search.press("Enter");
  await expect(page.getByRole("textbox", { name: "搜索模型" })).toHaveValue(
    "alice",
  );
  await expect(footer.getByRole("link", { name: "服务条款" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "隐私政策" })).toBeVisible();
});

test("mobile homepage has one search field and keeps categories in the menu", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "搜索资源" });
  await expect(search).toHaveCount(1);
  const searchRow = await search.boundingBox();
  const brand = await page
    .getByRole("link", { name: "KohakuHub" })
    .boundingBox();
  expect(searchRow!.y).toBeGreaterThan(brand!.y + brand!.height);
  const footer = page.getByRole("navigation", { name: "页脚导航" });
  await expect(footer.getByRole("link")).toHaveText(["文档", "关于"]);
  await page.getByRole("button", { name: "菜单" }).click();
  const menu = page.getByRole("navigation", { name: "移动导航" });
  await expect(menu.getByRole("link", { name: "模型" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "应用空间" })).toBeVisible();
  await expect(
    menu.locator('a[href="https://github.com/KohakuBlueleaf/KohakuHub"]'),
  ).toBeVisible();
  await expect(menu.getByRole("button", { name: "搜索资源" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "社区" })).toHaveCount(0);
  await menu.getByRole("link", { name: "数据集" }).click();
  await expect(page).toHaveURL(/\/datasets$/);
  await expect(page.locator("header").getByRole("searchbox")).toHaveCount(1);
  expect(await search.boundingBox()).toEqual(searchRow);
  await search.fill("demo");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/datasets\?focus=search&search=demo$/);
  await expect(page.getByRole("textbox", { name: "搜索数据集" })).toHaveValue(
    "demo",
  );
});

test("homepage flow changes path geometry and respects reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  const waves = page.locator(".home-flow-motion svg");
  await expect(waves).toHaveCount(2);
  const lengths = await waves.evaluateAll(async (layers) => {
    const waves = layers as SVGSVGElement[];
    waves.forEach((wave) => wave.pauseAnimations());
    const frames = [];
    for (const time of [0, 12, 24]) {
      waves.forEach((wave) => wave.setCurrentTime(time));
      await new Promise(requestAnimationFrame);
      frames.push(
        waves.map((wave) => wave.querySelector("path")!.getTotalLength()),
      );
    }
    return frames;
  });
  for (const [index, length] of lengths[0].entries()) {
    expect(Math.abs(lengths[1][index] - length)).toBeGreaterThan(0.5);
    expect(lengths[2][index]).toBeCloseTo(length, 2);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(waves).toHaveCount(0);
  for (const wave of await page.locator(".home-flow-static img").all()) {
    await expect(wave).toBeVisible();
  }
});

test("login validates, submits and restores session state", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.goto("/login");
  await page
    .locator("main")
    .getByRole("button", { name: "登录", exact: true })
    .click();
  await expect(page.getByText("请输入用户名")).toBeVisible();
  await page.getByPlaceholder("请输入用户名").fill("alice");
  await page.getByPlaceholder("请输入密码").fill("password");
  await page
    .locator("main")
    .getByRole("button", { name: "登录", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.locator("header").getByText("账户", { exact: true }).first(),
  ).toBeVisible();
});

for (const path of [
  "/register",
  "/about",
  "/privacy",
  "/terms",
  "/docs",
  "/docs/getting-started",
  "/get-started",
  "/self-hosted",
  "/contributing",
  "/models",
  "/datasets",
  "/spaces",
  "/organizations",
]) {
  test(`public page ${path} renders without runtime errors`, async ({
    page,
    errors,
    authenticate,
  }) => {
    void errors;
    void authenticate;
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("main")).not.toHaveText("Loading...");
  });
}
for (const path of [
  "/new",
  "/settings",
  "/alice",
  "/alice/models",
  "/alice/storage",
  "/organizations/new",
  "/organizations/team",
  "/organizations/team/settings",
  "/organizations/team/storage",
  "/organizations/team/models",
  "/models/alice/demo",
  "/models/alice/demo/tree/main",
  "/models/alice/demo/blob/main/config.json",
  "/models/alice/demo/upload/main",
  "/models/alice/demo/edit/main/config.json",
  "/models/alice/demo/settings",
]) {
  test(`authenticated page ${path} renders without runtime errors`, async ({
    page,
    errors,
    authenticate,
  }) => {
    void errors;
    authenticate();
    await page.goto(path);
    await expect(page.locator("main").first()).toBeVisible();
    await page.waitForTimeout(350);
    await expect(page.locator("body")).not.toHaveText("");
  });
}

test("admin login, table cells and top navigation work", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByPlaceholder("管理员令牌").fill("test-admin-token");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/?$/);
  await page.getByRole("link", { name: "用户", exact: true }).click();
  await expect(page.getByText("alice", { exact: true }).first()).toBeVisible();
  for (const name of [
    "仓库",
    "提交",
    "存储",
    "回退源",
    "数据库",
    "配额",
    "邀请",
    "总览",
  ]) {
    const menu = page
      .getByRole("navigation", { name: "管理导航" })
      .getByRole("link", { name, exact: true });
    if (await menu.count()) {
      await menu.first().click();
      await page.waitForTimeout(200);
    }
  }
});

test("mobile navigation opens and closes", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "菜单", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "模型", exact: true })
    .click();
  await expect(page).toHaveURL(/\/models$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("small file upload hashes, preuploads and commits selected files", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  authenticate();
  await page.route("**/preupload/main", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.files[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    await route.fulfill({
      json: {
        files: body.files.map((file: any) => ({
          ...file,
          uploadMode: "regular",
          shouldIgnore: false,
        })),
      },
    });
  });
  const committed = page.waitForRequest(
    (request) =>
      request.method() === "POST" && request.url().includes("/commit/main"),
  );
  await page.goto("/models/alice/demo/upload/main");
  await page.locator("input[type=file]").setInputFiles({
    name: "hello.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello React"),
  });
  await expect(
    page.getByText("hello.txt", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "上传文件", exact: true }).click();
  expect((await committed).postData()).toContain("hello.txt");
  await expect(page.getByText("Upload error:")).toHaveCount(0);
});

test("editing warns before navigating away from unsaved content", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  authenticate();
  await page.goto("/models/alice/demo/edit/main/config.json");
  const editor = page.locator(".cm-content");
  await expect(editor).toBeVisible();
  await editor.fill('{"changed":true}');
  let warnings = 0;
  page.on("dialog", async (dialog) => {
    warnings++;
    await dialog.dismiss();
  });
  await page
    .locator("header")
    .getByRole("link", { name: "模型", exact: true })
    .click();
  await expect(page).toHaveURL(/\/edit\/main\/config.json$/);
  expect(warnings).toBe(1);
});
