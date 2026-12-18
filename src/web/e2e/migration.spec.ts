import { adminNavigate } from "./admin-navigation";
import { test, expect } from "./fixtures";

for (const path of ["/", "/admin/login"]) {
  test(`site and browser themes select their own logo on ${path}`, async ({
    page,
    authenticate,
  }) => {
    void authenticate;
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto(path);

    const logo = page.locator(".design-icon-brand img:visible");
    const favicon = () =>
      page.locator('link[rel="icon"]').evaluateAll((links) =>
        links
          .filter((link) => matchMedia((link as HTMLLinkElement).media).matches)
          .map((link) => new URL((link as HTMLLinkElement).href).pathname),
      );

    await expect(logo).toHaveAttribute("src", "/images/logo-square-dark.svg?v=4");
    expect(await favicon()).toEqual(["/favicon.svg"]);
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await favicon()).toEqual(["/images/favicon-dark.svg"]);
    await expect(logo).toHaveAttribute("src", "/images/logo-square-dark.svg?v=4");
  });
}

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
  await expect(footer.getByRole("link")).toHaveCount(3);
  await expect(footer.getByRole("link", { name: "GitHub" })).toBeVisible();
  await page.getByRole("button", { name: /点击切换到深色/ }).click();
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
  const trigger = page.getByRole("button", { name: "搜索资源" });
  await expect(page.locator(".mi-topbar")).toHaveCSS("height", "56px");
  await expect(search).toBeHidden();
  await trigger.click();
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(trigger).toBeFocused();
  const footer = page.getByRole("navigation", { name: "页脚导航" });
  await expect(footer.getByRole("link")).toHaveText([
    "文档",
    "关于",
    "组织目录",
  ]);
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
  await expect(page.getByRole("heading", { name: "数据集", exact: true })).toBeVisible();
  await trigger.click();
  await expect(search).toBeFocused();
  await search.fill("demo");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/datasets\?focus=search&search=demo$/);
  await expect(page.getByRole("textbox", { name: "搜索数据集" })).toHaveValue(
    "demo",
  );
});

test("organization discovery stays public outside the primary navigation", async ({
  page,
  authenticate,
}) => {
  void authenticate;
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("link", { name: "组织", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "账户", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "页脚导航" })
    .getByRole("link", { name: "组织目录" })
    .click();
  await expect(page).toHaveURL(/\/organizations$/);
  await expect(
    page.getByRole("heading", { name: "组织", exact: true }),
  ).toBeVisible();
  const list = page.getByRole("list", { name: "组织目录" });
  await expect(list).toHaveClass(/mi-content-list/);
  await list.getByRole("link", { name: "team" }).click();
  await expect(page).toHaveURL(/\/organizations\/team$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/models?*", (route) =>
    route.fulfill({ json: [{ id: "team/sample", private: false, downloads: 0 }] }),
  );
  await page.getByRole("navigation", { name: "组织功能" }).getByRole("link", { name: "模型" }).click();
  const repos = page.getByRole("list", { name: "组织仓库" });
  await expect(repos.getByText("0 次下载")).toBeVisible();
  await expect(repos.locator(".mi-row").first()).toHaveCSS("height", "52px");
  await expect(repos.getByRole("link", { name: "team/sample" })).toHaveAttribute("href", "/models/team/sample");
});

test("account menu groups documentation and creation, with public docs and a mobile bucket icon", async ({
  page,
  authenticate,
}) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  const primary = page.getByRole("navigation", { name: "主导航" });
  await expect(header.getByRole("link", { name: "文档" })).toHaveAttribute(
    "href",
    "/docs",
  );
  await expect(primary.getByRole("link", { name: "文档" })).toHaveCount(0);
  await expect(primary.getByRole("link", { name: "存储桶" })).toHaveCount(0);

  authenticate();
  await page.route("**/api/site-config", (route) =>
    route.fulfill({ json: { buckets_enabled: true } }),
  );
  await page.reload();
  await expect(
    primary.getByRole("link", { name: "存储桶" }),
  ).toBeVisible();
  await expect(header.getByRole("link", { name: "文档" })).toHaveCount(0);
  await expect(
    header.getByRole("button", { name: "新建", exact: true }),
  ).toHaveCount(0);
  const account = header.getByRole("button", { name: "账户", exact: true });
  await account.click();
  const menu = page.getByRole("menu", {name:"账户"});
  await expect(menu.getByRole("menuitem")).toHaveText([
    "个人主页",
    "我的组织",
    "设置",
    "文档",
    "新建模型",
    "新建数据集",
    "新建应用空间",
    "新建组织",
    "退出登录",
  ]);
  await page.keyboard.press("Home");
  await expect(menu.getByRole("menuitem", {name:"个人主页"})).toBeFocused();
  for(const label of ["我的组织","设置","文档"]) {
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem",{name:label,exact:true})).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/docs\/?$/);
  for (const [label, href] of [
    ["新建模型", "/new?type=model"],
    ["新建数据集", "/new?type=dataset"],
    ["新建应用空间", "/new?type=space"],
    ["新建组织", "/organizations/new"],
  ]) {
    await account.click();
    await menu.getByRole("menuitem", { name: label, exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === href);
  }
  await expect(page.getByRole("heading", { name: "新建组织" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await header.getByRole("button", { name: "菜单" }).click();
  const mobile = page.getByRole("navigation", { name: "移动导航" });
  await expect(
    mobile
      .getByRole("link", { name: "存储桶" })
      .locator(".i-carbon-object-storage"),
  ).toBeVisible();
  await expect(mobile.getByRole("link", { name: "文档" })).toHaveAttribute(
    "href",
    "/docs",
  );
  await expect(mobile.getByRole("link", { name: "新建组织" })).toHaveAttribute(
    "href",
    "/organizations/new",
  );
});

test("account avatar follows profile uploads and the dropdown uses the page surface", async ({
  page,
  authenticate,
}) => {
  authenticate();
  let avatar: Buffer | undefined;
  await page.route("**/api/users/alice/avatar?*", (route) =>
    avatar
      ? route.fulfill({
          contentType: "image/png",
          headers: { "X-Avatar-Source": "custom" },
          body: avatar,
        })
      : route.fulfill({ status: 404, body: "" }),
  );
  let image: Buffer;
  await page.route("**/api/users/alice/avatar", (route) => {
    if (route.request().method() === "POST") avatar = image;
    if (route.request().method() === "DELETE") avatar = undefined;
    return route.fulfill({ json: { success: true } });
  });
  await page.goto("/settings");
  const account = page.getByRole("button", { name: "账户", exact: true });
  const triggerAvatar = account.locator(".paper-account-avatar");
  await expect(triggerAvatar).toHaveText("A");
  await expect(triggerAvatar.locator("img")).toHaveCount(0);
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#657A93";
    ctx.fillRect(0, 0, 64, 64);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  image = Buffer.from(png, "base64");
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: image,
    });
  const crop = page.getByRole("dialog", { name: "裁剪头像" });
  await crop.getByRole("button", { name: "上传头像" }).click();
  await expect(crop).toHaveCount(0);
  await expect(triggerAvatar.locator("img")).toBeVisible();
  await account.click();
  const menu = page.getByRole("menu");
  const popup = menu;
  await expect(menu.locator(".paper-account-avatar img")).toBeVisible();
  await expect(popup).toHaveCSS("background-color", /color\(srgb 0\.98823\d+ .* \/ 0\.8\)/);
  await expect(popup).toHaveCSS("border-top-width", "0px");
  await expect(popup).toHaveCSS("border-radius", "6px");
  await expect(popup).toHaveCSS("backdrop-filter", "blur(24px)");
  await expect(page.locator(".mi-modal-mask")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await page.getByRole("button", { name: /点击切换到深色/ }).click();
  await account.click();
  await expect(popup).toHaveCSS("background-color", /color\(srgb 0\.10196\d+ .* \/ 0\.8\)/);
  await expect(popup).toHaveCSS("border-top-width", "0px");
  await expect(popup).toHaveCSS("backdrop-filter", "blur(24px)");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "菜单", exact: true }).click();
  await expect(
    page
      .getByRole("navigation", { name: "移动导航" })
      .locator(".paper-account-avatar img"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/models");
  await expect(
    page.locator(".repository-row .repo-avatar img").first(),
  ).toBeVisible();
  await page.goto("/settings");
  await page
    .locator(".avatar-upload-container")
    .getByRole("button", { name: "删除", exact: true })
    .click();
  await page
    .getByRole("alertdialog", { name: "Confirm Delete" })
    .getByRole("button", { name: "删除", exact: true })
    .click();
  await expect(triggerAvatar).toHaveText("A");
  await expect(triggerAvatar.locator("img")).toHaveCount(0);

  for (const path of ["/models", "/datasets"]) {
    await page.goto(path);
    const card = page.locator(".repository-row").first();
    await expect(card.locator(".mi-card-title")).toContainText("alice");
    await expect(card.locator(".repo-avatar")).toHaveText("A");
  }
  await expect(triggerAvatar).toHaveCSS("border-radius", "50%");
});

test("account organization entry focuses the existing list on desktop, mobile, and reload", async ({
  page,
  authenticate,
}) => {
  authenticate();
  await page.goto("/models");
  const account = page.getByRole("button", { name: "账户", exact: true });
  const openOrganizations = async () => {
    await account.click();
    await page.getByRole("menuitem", { name: "我的组织" }).click();
  };
  const heading = page.getByRole("heading", { name: "我的组织" });
  await openOrganizations();
  await expect(page).toHaveURL(/\/settings\?focus=organizations$/);
  await expect(heading).toBeFocused();
  await expect(
    page.getByRole("link", { name: "team", exact: true }),
  ).toHaveAttribute("href", "/organizations/team");
  await page.getByRole("tab", { name: "API 令牌" }).click();
  await expect(heading).toHaveCount(0);
  await openOrganizations();
  await expect(heading).toBeFocused();
  await page.route("**/api/whoami-v2", (route) =>
    route.fulfill({
      json: {
        id: 1,
        name: "alice",
        email: "alice@example.com",
        emailVerified: true,
        orgs: [],
      },
    }),
  );
  await page.reload();
  await expect(heading).toBeFocused();
  await expect(page.getByText("暂无组织", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "菜单" }).click();
  const menu = page.getByRole("navigation", { name: "移动导航" });
  await expect(
    menu.getByRole("link", { name: "组织", exact: true }),
  ).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "新建组织" })).toHaveAttribute(
    "href",
    "/organizations/new",
  );
  await menu.getByRole("link", { name: "我的组织" }).click();
  await expect(heading).toBeFocused();
  await expect(menu).toBeHidden();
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
    page.getByRole("banner").getByRole("button",{name:"账户",exact:true}),
  ).toBeVisible();
});

test("repository type keeps its selected state and submits its API value", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  authenticate();
  await page.goto("/new?type=dataset");

  const types = page.getByRole("radiogroup", { name: "仓库类型" });
  const dataset = types.getByRole("radio", { name: "数据集" });
  await expect(dataset).toBeChecked();
  const label = types.getByText("数据集", { exact: true });
  await expect(label).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(label).toHaveCSS("border-bottom-width", "0px");
  await expect(types).toHaveCSS("border-bottom-width", "0px");
  const underline = () => label.evaluate((el) => getComputedStyle(el, "::after").height);
  expect(await underline()).toBe("1px");
  await dataset.focus();
  await page.keyboard.press("ArrowRight");
  await expect(types.getByRole("radio", { name: "应用空间" })).toBeChecked();
  await expect(dataset).not.toBeChecked();
  expect(await underline()).not.toBe("1px");
  await page.getByPlaceholder("my-awesome-space").fill("demo");

  const [request] = await Promise.all([
    page.waitForRequest("**/api/repos/create"),
    page.getByRole("button", { name: "创建应用空间" }).click(),
  ]);
  expect(request.postDataJSON()).toMatchObject({ type: "space", name: "demo" });
  await expect(page).toHaveURL(/\/spaces\/alice\/demo$/);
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
    await expect(page.locator(".mi-topbar")).toHaveCSS(
      "border-bottom-width",
      "0px",
    );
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
    await expect(page.locator(".mi-topbar")).toHaveCSS(
      "border-bottom-width",
      "0px",
    );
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
  for (const [label, path] of [
    ["用户", "users"], ["仓库", "repositories"], ["提交", "commits"],
    ["存储", "storage"], ["配额", "QuotaOverview"], ["邀请", "invitations"],
    ["运行与凭据", "operations"], ["回退源", "fallback-sources"],
    ["数据库", "DatabaseViewer"], ["总览", ""],
  ]) {
    await adminNavigate(page, label);
    await expect(page).toHaveURL(path ? new RegExp("/admin/" + path + "$") : /\/admin\/?$/);
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    if (label === "用户") await expect(page.getByText("alice", { exact: true }).first()).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/DatabaseViewer$/);
  await expect(page.getByRole("main")).toBeVisible();
});

test("后台分组导航在断点两侧均支持键盘、返回和焦点恢复", async ({page, authenticate, errors}) => {
  void errors;
  void authenticate;
  await page.goto("/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("fixture");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("heading", { name: "总览" })).toBeVisible();
  const open = page.getByRole("button", { name: "打开导航" });
  for (const width of [1024, 960, 959, 390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    const resource = page.getByRole("button", {name: "资源", exact: true});
    if (width >= 960) {
      await expect(open).toBeHidden();
      await resource.press("ArrowDown");
      await expect(page.getByRole("link", {name: "提交", exact: true})).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(resource).toBeFocused();
    } else {
      await open.click();
      await resource.click();
      const back = page.getByRole("button", {name: "返回主导航"});
      await expect(back).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(resource).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(open).toBeFocused();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await adminNavigate(page, "配额");
  await expect(page).toHaveURL(/\/admin\/QuotaOverview$/);
  await expect(page.getByRole("heading", { name: /配额/ }).first()).toBeVisible();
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
  const trigger = page.getByRole("button", { name: "菜单", exact: true });
  const dialog = page.getByRole("dialog", { name: "菜单", exact: true });
  const overlay = page.locator(".mi-drawer-mask");
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  await expect(overlay).toHaveCSS("backdrop-filter", "blur(8px)");
  await expect(dialog).toHaveCSS("border-radius", "0px");
  await expect(dialog).toHaveCSS("border-left-width", "1px");
  await expect(dialog).toHaveCSS("border-left-color", "rgb(199, 205, 200)");
  await expect(dialog.getByRole("link", { name: "登录", exact: true })).toHaveAttribute("href", "/login");
  await expect(dialog.getByRole("link", { name: "注册", exact: true })).toHaveAttribute("href", "/register");
  const close = dialog.getByRole("button", { name: "关闭菜单", exact: true });
  await expect(close).toHaveCSS("height", "40px");
  expect((await close.boundingBox())!.width).toBeGreaterThanOrEqual(40);
  await expect(close).toBeFocused();
  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "模型", exact: true })
    .click();
  await expect(page).toHaveURL(/\/models$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("short dark mobile menu scrolls without moving close or logout", async ({
  page,
  authenticate,
}) => {
  authenticate();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/datasets");
  const trigger = page.getByRole("button", { name: "菜单", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "菜单", exact: true });
  const overlay = page.locator(".mi-drawer-mask");
  const close = dialog.getByRole("button", { name: "关闭菜单", exact: true });
  const logout = dialog.getByRole("button", { name: "退出登录", exact: true });
  await expect.poll(() => dialog.boundingBox()).toEqual({ x: 0, y: 0, width: 320, height: 568 });
  await expect(overlay).toHaveCSS("backdrop-filter", "blur(8px)");
  await expect(dialog).toHaveCSS("border-left-color", "rgb(58, 82, 104)");
  const closeBefore = await close.boundingBox();
  const logoutBefore = await logout.boundingBox();
  const body = dialog.locator(".mi-dialog-body");
  expect(await body.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
    return node.scrollTop;
  })).toBeGreaterThan(0);
  expect(await close.boundingBox()).toEqual(closeBefore);
  expect(await logout.boundingBox()).toEqual(logoutBefore);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "abyssus");
  await expect(page).toHaveURL(/\/datasets$/);
  await trigger.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(dialog).toHaveCount(0);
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
  const link = page
    .locator("header")
    .getByRole("link", { name: "模型", exact: true });
  await link.click();
  const dialog = page.getByRole("alertdialog", { name: "放弃未保存的修改？" });
  await expect(dialog.getByRole("button", { name: "继续编辑" })).toBeFocused();
  await page.mouse.click(8, 8);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/edit\/main\/config.json$/);
  await expect(editor).toContainText("changed");
  await link.click();
  await dialog.getByRole("button", { name: "放弃修改" }).click();
  await expect(page).toHaveURL(/\/models$/);
});

test("后台顶栏快速划过不展开，进入面板不误切换，点击立即响应", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  void authenticate;
  await page.clock.install();
  await page.goto("/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("fixture");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("heading", { name: "总览" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "主导航" });
  const resource = nav.getByRole("button", { name: "资源", exact: true });
  const system = nav.getByRole("button", { name: "系统", exact: true });
  await resource.waitFor();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const active = () =>
    nav.locator('button[aria-expanded="true"]').allTextContents();
  await resource.hover();
  await page.clock.runFor(120);
  await system.hover();
  await page.clock.runFor(120);
  await page.mouse.move(15, 400);
  await page.clock.runFor(300);
  expect(await active()).toEqual([]);
  await resource.hover();
  await page.clock.runFor(249);
  expect(await active()).toEqual([]);
  await page.clock.runFor(1);
  expect(await active()).toEqual(["资源"]);
  await system.hover();
  await page.clock.runFor(120);
  await nav.getByRole("link", { name: "提交", exact: true }).hover();
  await page.clock.runFor(300);
  expect(await active()).toEqual(["资源"]);
  await system.hover();
  await page.clock.runFor(249);
  expect(await active()).toEqual(["资源"]);
  await page.clock.runFor(1);
  expect(await active()).toEqual(["系统"]);
  await resource.click();
  expect(await active()).toEqual(["资源"]);
});
