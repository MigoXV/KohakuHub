import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

test("account playback preference defaults on and survives reload", async ({ page, authenticate, errors }) => {
  void errors;
  authenticate();
  let saved: boolean | undefined;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/whoami-v2", (route) =>
    route.fulfill({ json: { id: "1", name: "alice", orgs: [], datasetAudioOpus: saved } }),
  );
  await page.route("**/api/users/alice/settings", async (route) => {
    expect(route.request().method()).toBe("PUT");
    expect(route.request().postDataJSON()).toEqual({ dataset_audio_opus: false });
    saved = false;
    await route.fulfill({ json: { success: true } });
  });
  await page.goto("/settings");
  const tab = page.getByRole("tab", { name: "播放偏好" });
  const setting = page.getByRole("switch", { name: "优先使用 Opus" });
  await tab.click();
  await expect(setting).toBeChecked();
  await setting.press("Space");
  await expect(setting).not.toBeChecked();
  await page.reload();
  await tab.click();
  await expect(setting).not.toBeChecked();
});
async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("test-admin-token");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/?$/);
}
async function adminNavigate(page: Page, label: string) {
  await page
    .getByRole("navigation", { name: "管理导航" })
    .getByRole("link", { name: label, exact: true })
    .click();
}
for (const theme of ["light", "dark"]) {
  test(`${theme}: repository tabs keep their content and file navigation`, async ({
    page,
    authenticate,
    errors,
  }) => {
    void errors;
    authenticate();
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme,
    );
    const readmeRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/resolve/main/README.md"))
        readmeRequests.push(request.url());
    });
    await page.goto("/models/alice/demo");
    await expect(
      page.getByRole("button", { name: "模型说明", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".markdown-body")).toContainText("A test model.");
    const cardReadmeRequests = readmeRequests.length;
    await page.getByRole("button", { name: "文件", exact: true }).click();
    await expect(page).toHaveURL(/\/tree\/main$/);
    await expect(
      page.getByText("README.md", { exact: true }).first(),
    ).toBeVisible();
    expect(readmeRequests).toHaveLength(cardReadmeRequests);
    await page.getByText("config.json", { exact: true }).first().click();
    await expect(page).toHaveURL(/\/blob\/main\/config.json$/);
    await page.goto("/models/alice/demo?tab=metadata");
    await expect(page).toHaveURL(/\/models\/alice\/demo$/);
    await expect(page.locator(".repo-tabs button")).toHaveCount(3);
    await expect(page.locator(".markdown-body")).toContainText("A test model.");
    await expect(page.locator(".repo-card-metadata")).toHaveCount(0);
    const redirectedReadmeRequests = readmeRequests.length;
    await page.getByRole("button", { name: "提交", exact: true }).click();
    await expect(page).toHaveURL(/\/commits\/main$/);
    await expect(page.locator("main").first()).toContainText("暂无提交");
    expect(readmeRequests).toHaveLength(redirectedReadmeRequests);
  });
}
test("source dialogs preserve create and edit API modes", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  void authenticate;
  const source = {
    id: 7,
    name: "Community",
    url: "https://example.com",
    source_type: "kohakuhub",
    namespace: "team",
    priority: 50,
    token: "",
    enabled: true,
    created_at: "2026-10-18T10:30:00Z",
  };
  const writes: { method: string; body: any }[] = [];
  await page.route("**/admin/api/fallback-sources**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/cache/stats"))
      return route.fulfill({
        json: { size: 1, maxsize: 100, ttl_seconds: 60, usage_percent: 1 },
      });
    if (req.method() !== "GET") {
      writes.push({ method: req.method(), body: req.postDataJSON() });
      return route.fulfill({ json: source });
    }
    return route.fulfill({ json: [source] });
  });
  await loginAdmin(page);
  await adminNavigate(page, "回退源");
  await page.getByRole("button", { name: "添加来源", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("添加回退源");
  await dialog
    .getByRole("textbox", { name: "来源名称", exact: true })
    .fill("Public Models");
  await dialog
    .getByRole("textbox", { name: "来源 URL", exact: true })
    .fill("https://example.org");
  await dialog.getByRole("button", { name: "创建", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes[0]).toMatchObject({
    method: "POST",
    body: {
      name: "Public Models",
      url: "https://example.org",
      source_type: "huggingface",
      enabled: true,
    },
  });
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  await expect(
    dialog.getByRole("textbox", { name: "来源名称", exact: true }),
  ).toHaveValue("Community");
  await dialog
    .getByRole("textbox", { name: "来源名称", exact: true })
    .fill("Community updated");
  await dialog.getByRole("button", { name: "更新", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes[1]).toMatchObject({
    method: "PUT",
    body: {
      name: "Community updated",
      source_type: "kohakuhub",
      namespace: "team",
      priority: 50,
    },
  });
});
test("database selection, execution and exports use the existing API", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  void authenticate;
  await page.route("**/admin/api/database/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/tables"))
      return route.fulfill({
        json: { tables: [{ name: "user", row_count: 1 }] },
      });
    if (path.endsWith("/templates"))
      return route.fulfill({
        json: {
          templates: [
            { name: "全部用户", sql: 'SELECT username FROM "user" LIMIT 10;' },
          ],
        },
      });
    expect(route.request().postDataJSON()).toEqual({
      sql: 'SELECT username FROM "user" LIMIT 10;',
    });
    return route.fulfill({
      json: {
        columns: ["username"],
        rows: [{ username: "alice" }],
        count: 1,
        truncated: false,
      },
    });
  });
  await loginAdmin(page);
  await adminNavigate(page, "数据库");
  await expect(page.getByText("运行查询以查看结果")).toBeVisible();
  await page.getByRole("button", { name: "user 1", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "SQL 查询", exact: true }),
  ).toHaveValue('SELECT * FROM "user" LIMIT 100;');
  await page.getByRole("button", { name: "全部用户", exact: true }).click();
  await page.getByRole("button", { name: "执行查询", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "alice", exact: true }),
  ).toBeVisible();
  for (const format of ["CSV", "JSON"]) {
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: `导出 ${format}`, exact: true })
      .click();
    expect((await download).suggestedFilename()).toMatch(
      new RegExp(`\\.${format.toLowerCase()}$`),
    );
  }
  await page.getByRole("button", { name: "清空", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "SQL 查询", exact: true }),
  ).toHaveValue("");
  await expect(page.getByText("运行查询以查看结果")).toBeVisible();
});
test("storage navigation and confirmed deletion preserve object keys", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  void authenticate;
  const prefixes: string[] = [],
    deleted: string[] = [];
  await page.route("**/admin/api/storage/objects**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.method() === "DELETE") {
      deleted.push(decodeURIComponent(url.pathname));
      return route.fulfill({ json: {} });
    }
    prefixes.push(url.searchParams.get("prefix") || "");
    return route.fulfill({
      json: {
        objects: [
          { key: "models/demo/config.json", size: 128 },
          { key: "README.md", size: 64 },
        ],
      },
    });
  });
  await loginAdmin(page);
  await adminNavigate(page, "存储");
  await expect(
    page.getByRole("button", { name: "删除", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "models/", exact: true }).click();
  await page.getByRole("button", { name: "demo/", exact: true }).click();
  await page
    .getByRole("radio", { name: "选择文件 config.json", exact: true })
    .check();
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "models/demo/config.json",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "取消", exact: true })
    .click();
  expect(deleted).toEqual([]);
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "确认", exact: true })
    .click();
  await expect.poll(() => deleted.length).toBe(1);
  expect(deleted).toEqual([
    "/admin/api/storage/objects/models/demo/config.json",
  ]);
  await page.getByRole("button", { name: "根目录", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "models/", exact: true }),
  ).toBeVisible();
  expect(prefixes).toContain("models/demo/");
});
test("create user submits fields and verification state", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  void authenticate;
  let body: any;
  await page.route("**/admin/api/users", async (route) => {
    if (route.request().method() === "POST") {
      body = route.request().postDataJSON();
      return route.fulfill({ json: { username: "new-user" } });
    }
    return route.fallback();
  });
  await loginAdmin(page);
  await adminNavigate(page, "用户");
  const create = page.getByRole("button", { name: "创建用户", exact: true });
  await create.click();
  const dialog = page.getByRole("dialog");
  const overlay = page.locator(".react-modal-overlay");
  await expect(dialog).toHaveCSS("background-color", "rgb(248, 247, 242)");
  await expect(dialog).toHaveCSS("border-radius", "12px");
  await expect(dialog).toHaveCSS("border-top-width", "1px");
  await expect(dialog).toHaveCSS("border-top-color", "rgb(199, 205, 200)");
  await expect(overlay).toHaveCSS("background-color", /color\(srgb 0\.972549 .* \/ 0\.1\)/);
  await expect(overlay).toHaveCSS("backdrop-filter", "blur(8px)");
  await expect(dialog).toHaveCSS("backdrop-filter", "none");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();
  await page.getByRole("button", { name: "切换苍渊深色主题" }).click();
  await create.click();
  await expect(dialog).toHaveCSS("background-color", "rgb(8, 10, 13)");
  await expect(dialog).toHaveCSS("border-top-color", "rgb(58, 82, 104)");
  await expect(overlay).toHaveCSS("background-color", /color\(srgb 0\.031372[56] .* \/ 0\.16\)/);
  await expect(overlay).toHaveCSS("backdrop-filter", "blur(8px)");
  await dialog.getByLabel("用户名", { exact: true }).fill("new-user");
  await dialog.getByLabel("邮箱", { exact: true }).fill("new@example.com");
  await dialog.getByLabel("密码", { exact: true }).fill("test-password");
  await dialog.getByText("邮箱已验证", { exact: false }).click();
  await expect(dialog.getByRole("checkbox")).toBeChecked();
  await dialog.getByRole("button", { name: "创建用户", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(body).toMatchObject({
    username: "new-user",
    email: "new@example.com",
    password: "test-password",
    email_verified: true,
  });
});

test("legacy model metadata links return to the card with additional details", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  authenticate();
  await page.route("**/resolve/main/README.md", (route) =>
    route.fulfill({
      body: "---\nlicense: mit\nlanguage: en\nmetrics: [accuracy]\n---\n# Demo\n\nA test model.",
      contentType: "text/plain",
    }),
  );
  await page.goto("/models/alice/demo?tab=metadata&source=old#demo");
  await expect(page).toHaveURL(/\/models\/alice\/demo\?source=old#demo$/);
  const tags = page.getByRole("list", { name: "仓库标签" });
  await expect(tags.getByText("MIT License", { exact: true })).toBeVisible();
  const details = page.locator(".repo-card-metadata");
  await expect(details.getByText("accuracy", { exact: true })).toBeHidden();
  await details.locator("summary").click();
  await expect(details.getByText("accuracy", { exact: true })).toBeVisible();
  await expect(details.getByText("MIT License", { exact: true })).toHaveCount(0);
});
test("organization creation follows the two-column design and keeps keyboard focus visible", async ({
  page,
  authenticate,
}) => {
  authenticate();
  await page.goto("/organizations/new");
  const name = page.getByRole("textbox", { name: "组织名称" });
  const description = page.getByRole("textbox", { name: "说明" });
  const submit = page.getByRole("button", { name: "创建组织" });
  const cancel = page.getByRole("link", { name: "取消" });
  const about = page.getByRole("complementary", { name: "关于组织" });
  await expect(page.getByRole("heading", { name: "新建组织" })).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 460 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(about).toBeVisible();
    const formBounds = (await name
      .locator("xpath=ancestor::form")
      .boundingBox())!;
    const aboutBounds = (await about.boundingBox())!;
    if (viewport.width === 1440) {
      expect(formBounds.width).toBeCloseTo(736);
      expect(aboutBounds.y).toBeCloseTo(formBounds.y);
      expect(aboutBounds.x - formBounds.x - formBounds.width).toBeCloseTo(64);
    } else {
      expect(aboutBounds.x).toBeCloseTo(formBounds.x);
      expect(aboutBounds.y).toBeGreaterThan(formBounds.y + formBounds.height);
    }

    await description.focus();
    await page.keyboard.press("Shift+Tab");
    for (const control of [name, description, submit, cancel]) {
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS("outline-style", "solid");
      const outlineFits = await control.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const outline = getComputedStyle(element);
        const radius =
          parseFloat(outline.outlineWidth) + parseFloat(outline.outlineOffset);
        return bounds.left >= radius && bounds.right + radius <= innerWidth;
      });
      expect(outlineFits).toBe(true);
      if (control !== cancel) await page.keyboard.press("Tab");
    }
  }
  await name.fill("-invalid");
  expect(
    await name.evaluate(
      (field: HTMLInputElement) => field.validity.patternMismatch,
    ),
  ).toBe(true);
  await name.fill("team_test-1");
  expect(
    await name.evaluate((field: HTMLInputElement) => field.validity.valid),
  ).toBe(true);
  await cancel.click();
  await expect(page).toHaveURL(/\/organizations$/);
});

for (const path of [
  "/organizations/team/settings",
  "/organizations/team/members",
]) {
  test(`${path}: organization settings and member invitations stay reachable`, async ({
    page,
    authenticate,
    errors,
  }) => {
    void errors;
    authenticate();
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "组织设置", exact: true }),
    ).toBeVisible();
    const workspace = page.getByRole("navigation", { name: "组织功能" });
    await workspace.getByRole("link", { name: "设置", exact: true }).click();
    await expect(page.getByLabel("网站", { exact: true })).toBeVisible();
    await workspace.getByRole("link", { name: "成员", exact: true }).click();
    await page.getByRole("button", { name: "邀请成员", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await workspace.getByRole("link", { name: "邀请", exact: true }).click();
    await expect(page.getByRole("heading", { name: "邀请成员" })).toBeVisible();
  });
}
