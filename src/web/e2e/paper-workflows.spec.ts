import { adminNavigate } from "./admin-navigation";
import { test, expect } from "./fixtures";

test("窄屏登录校验在文档流中，主题可刷新恢复", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  const username = page.getByPlaceholder("请输入用户名");
  const password = page.getByPlaceholder("请输入密码");
  const button = page.getByRole("button", { name: "登录", exact: true });
  await expect(username).toHaveAttribute("autocomplete", "username");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  const before = await button.boundingBox();
  await username.press("Enter");
  await expect(username).toHaveAttribute("aria-invalid", "true");
  await expect(password).toHaveAttribute("aria-invalid", "true");
  const errorId = await password.getAttribute("aria-describedby");
  expect(
    await page.evaluate((id) => {
      const error = document.getElementById(id!);
      return (
        error?.textContent === "请输入密码" &&
        getComputedStyle(error).position === "static"
      );
    }, errorId),
  ).toBe(true);
  expect((await button.boundingBox())!.y).toBeGreaterThan(before!.y);
  await page.getByRole("button", { name: "菜单", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /点击切换到深色/ })
    .click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "abyssus");
  await expect(page.locator(".mi-topbar")).toHaveCSS(
    "background-color",
    "rgb(8, 10, 13)",
  );
});

test("令牌创建和复制失败后保留恢复路径", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  authenticate();
  const token = "fixture-credential-" + "a".repeat(140);
  let createAttempts = 0;
  await page.route("**/api/auth/tokens/create", (route) => {
    createAttempts += 1;
    return createAttempts === 1
      ? route.fulfill({ status: 503, json: { detail: "unavailable" } })
      : route.fulfill({ json: { success: true, token, token_id: 42 } });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("clipboard denied")) },
    });
    document.execCommand = () => false;
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/settings");
  await page.getByRole("tab", { name: "API 令牌" }).click();
  await page.getByLabel("令牌名称").fill("回归令牌");
  await page.getByRole("button", { name: "创建令牌" }).click();
  await expect(page.getByText("令牌创建失败，请重试",{exact:true})).toBeVisible();
  await expect(page.getByLabel("令牌名称")).toHaveValue("回归令牌");
  await page.getByRole("button", { name: "创建令牌" }).click();
  await expect(page.getByLabel("新 API 令牌")).toHaveValue(token);
  await expect(page.getByRole("button", { name: "创建令牌" })).toHaveCount(0);
  await page.getByRole("button", { name: "复制令牌" }).click();
  await expect(page.getByText("复制失败，请选中令牌手动复制",{exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await expect(page.getByLabel("令牌名称")).toBeFocused();
  await expect(page.getByLabel("新 API 令牌")).toHaveCount(0);
});

test("组织长名称与空状态在窄屏可读，访客没有管理操作", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  const longName = "researcher-" + "x".repeat(53);
  let empty = false;
  await page.route("**/api/organizations/team/members", (route) =>
    route.fulfill({
      json: empty
        ? []
        : Array.from({ length: 15 }, (_, index) => ({
            username: longName + index,
            fullname: longName + index,
            role: null,
          })),
    }),
  );
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/organizations/team/members");
  await expect(page.getByText(longName + "0", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "邀请成员", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^移除 / })).toHaveCount(0);
  expect(
    await page
      .locator(".org-panel")
      .evaluate(
        (panel) =>
          panel.scrollHeight > panel.clientHeight &&
          document.documentElement.scrollWidth === innerWidth,
      ),
  ).toBe(true);
  empty = true;
  await page.reload();
  await expect(page.getByText("暂无组织成员。")).toBeVisible();
});

test("后台仓库筛选可重置，单行与列表级所有者缺失各自可见", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  void authenticate;
  const base = {
    repo_type: "model",
    created_at: "2026-10-18T10:30:00Z",
    used_bytes: 72,
  };
  await page.route("**/admin/api/repositories?**", (route) => {
    const { searchParams } = new URL(route.request().url());
    const filtered = searchParams.get("namespace") === "alice";
    const rows = [
      {
        ...base,
        id: 2,
        namespace: "alice",
        name: "demo",
        full_id: "alice/demo",
      },
      {
        ...base,
        id: 1,
        namespace: "bob",
        name: "demo",
        full_id: "bob/demo",
        ...(filtered ? { owner_id: 5, owner_username: "bob" } : {}),
      },
    ];
    return route.fulfill({ json: { repositories: rows, total: rows.length } });
  });
  await page.goto("/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("fixture");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await adminNavigate(page, "仓库");
  await expect(
    page.getByText("所有者详情暂不可用", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("所有者未知", { exact: true })).toHaveCount(0);
  await page.getByLabel("命名空间", { exact: true }).fill("alice");
  await page.getByRole("combobox", { name: "仓库类型" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", {name:"全部类型"})).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", {name:"模型",exact:true})).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "仓库类型" })).toContainText(
    "模型",
  );
  await page.getByRole("button", { name: "应用", exact: true }).click();
  await expect(
    page.getByText("所有者详情暂不可用", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("所有者未知", { exact: true })).toHaveCount(1);
  await page.getByLabel("搜索仓库").fill("demo");
  await page.getByRole("button", { name: "重置", exact: true }).click();
  await expect(page.getByLabel("搜索仓库")).toHaveValue("");
  await expect(page.getByLabel("命名空间", { exact: true })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "仓库类型" })).toContainText(
    "全部类型",
  );
  await expect(
    page.getByText("所有者详情暂不可用", { exact: true }),
  ).toBeVisible();
  await page.route("**/admin/api/repositories/model/alice/demo", (route) =>
    route.fulfill({ json: { ...base, id: 2, full_id: "alice/demo", name: "demo", namespace: "alice" } }),
  );
  await page.getByRole("button", { name: "查看详情" }).first().click();
  const dialog = page.getByRole("dialog", { name: "alice/demo" });
  await expect(dialog).toHaveCSS("width", "960px");
  await expect(dialog).toHaveCSS("height", "600px");
  const tabs = dialog.getByRole("tablist");
  const before = await tabs.boundingBox();
  await tabs.getByRole("tab", { name: "操作" }).click();
  await expect(dialog.getByRole("tabpanel")).toHaveCSS("overflow-y", "auto");
  await dialog.getByRole("button", { name: "删除仓库" }).scrollIntoViewIfNeeded();
  expect(await tabs.boundingBox()).toEqual(before);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog).toHaveCSS("width", "390px");
  await expect(dialog).toHaveCSS("height", "844px");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
