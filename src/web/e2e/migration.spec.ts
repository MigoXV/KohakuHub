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
    page.getByRole("heading", { name: "KohakuHub 热门资源" }),
  ).toBeVisible();
  await expect(page.locator(".home-resource-row").first()).toBeVisible();
  await page.getByRole("button", { name: "切换苍渊深色主题" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("link", { name: "模型", exact: true }).first().click();
  await expect(page).toHaveURL(/\/models$/);
  await expect(page.getByText("为下一次实验寻找合适的模型。")).toBeVisible();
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

test("admin login, table cells and sidebar navigation work", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByPlaceholder("Admin Token").fill("test-admin-token");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/?$/);
  await page.getByRole("button", { name: "Users", exact: true }).click();
  await expect(page.getByText("alice", { exact: true }).first()).toBeVisible();
  for (const name of [
    "Repositories",
    "Commits",
    "Storage",
    "Fallback Sources",
    "Database",
    "Quota Overview",
    "Invitations",
    "Dashboard",
  ]) {
    const menu = page.getByRole("button", { name, exact: true });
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
