import { adminNavigate } from "./admin-navigation";
import { designFixture } from "./design-fixtures";
import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

async function openAdmin(page: Page, name: string) {
  await page.goto("/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("fixture");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await adminNavigate(page, name);
}

test("用户行保留常用操作，更多菜单可用键盘关闭，取消删除不发请求", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "DELETE") writes.push(r.url());
  });
  await openAdmin(page, "用户");
  const more = page.locator(".admin-more").first();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("删除用户", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("删除用户", { exact: true })).toBeHidden();
  await more.click();
  await page.getByText("删除用户", { exact: true }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  expect(writes).toEqual([]);
});
test("提交筛选保留作者和仓库，按实际记录判断能否翻页", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const requests: URLSearchParams[] = [];
  await page.route("**/admin/api/commits?**", (route) => {
    const q = new URL(route.request().url()).searchParams;
    requests.push(q);
    const start = Number(q.get("offset"));
    return route.fulfill({
      json: {
        commits: Array.from(
          { length: Math.min(21 - start, Number(q.get("limit"))) },
          (_, i) => ({
            id: 30 - i - start,
            username: "alice",
            message: "记录-" + (start + i),
            repo_full_id: "alice/demo",
            branch: "main",
            commit_id: "12345678abcdef",
          }),
        ),
      },
    });
  });
  await openAdmin(page, "提交");
  await expect(page.getByText("记录-19", { exact: true })).toBeVisible();
  await expect(page.getByText("记录-20", { exact: true })).toHaveCount(0);
  await page.getByLabel("仓库 ID").fill("alice/demo");
  await page.getByPlaceholder("按用户名筛选").fill("alice");
  await page.getByRole("button", { name: "应用筛选" }).click();
  await expect.poll(() => requests.at(-1)?.get("username")).toBe("alice");
  const next = page.getByRole("button", { name: "下一页" });
  await next.click();
  await expect(page.getByText("记录-20", { exact: true })).toBeVisible();
  expect(Object.fromEntries(requests.at(-1)!)).toMatchObject({
    limit: "21",
    offset: "20",
    repo_full_id: "alice/demo",
    username: "alice",
  });
  await expect(next).toBeDisabled();
  await page.getByRole("button", { name: "重置" }).click();
  await expect(page.getByLabel("仓库 ID")).toHaveValue("");
  await expect(next).toBeEnabled();
});

test("运行与凭据的六个视图共用导航，缓存和凭据操作须确认", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const writes: string[] = [];
  const data: Record<string, unknown> = {
    "health/dependencies": {
      dependencies: [{ name: "Valkey", status: "ok", latency_ms: 1 }],
    },
    "cache/stats": {
      metrics: {
        client_initialized: true,
        hits: { models: 120 },
        misses: { models: 6 },
      },
      memory: { available: true, used_memory: 2048, maxmemory: 0 },
    },
    sessions: { sessions: [{ id: 1, username: "alice" }] },
    tokens: { tokens: [] },
    "ssh-keys": { ssh_keys: [] },
    operations: { writes: [], cleanup: [] },
  };
  await page.route("**/admin/api/**", (route) => {
    if (route.request().method() !== "GET") writes.push(route.request().url());
    const json = data[new URL(route.request().url()).pathname.slice(11)];
    return json ? route.fulfill({ json }) : route.fallback();
  });
  await openAdmin(page, "运行与凭据");
  await expect(page.getByText("Valkey")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const tabs = page.getByRole("tablist", { name: "运维功能" });
  await expect(tabs).toHaveCSS("border-bottom-width", "0px");
  await expect(tabs.locator(".mi-button")).toHaveCount(0);
  await expect(tabs.getByRole("tab")).toHaveCount(6);
  for (const [name, label] of [
    ["L2 缓存", "models"],
    ["会话", "alice"],
    ["访问令牌", "没有匹配的记录。"],
    ["SSH 公钥", "没有匹配的记录。"],
    ["存储恢复", "提交发布"],
  ]) {
    await tabs.getByRole("tab", { name }).click();
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    for (const table of await page.locator(".admin-table-scroll").all()) {
      expect(
        await table.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
    if (name === "会话")
      await expect(page.getByRole("button", { name: "撤销" })).toBeInViewport();
    if (name === "L2 缓存" || name === "会话") {
      await page
        .getByRole("button", {
          name: name === "会话" ? "撤销" : "重置指标计数",
        })
        .click();
      await page.getByRole("button", { name: "取消", exact: true }).click();
    }
  }
  expect(writes).toEqual([]);
});

test("窄屏用户列表可直接操作，长邮箱不把页面撑宽", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const email =
    "extremely-long-address-without-spaces-or-breakpoints@example.com";
  await page.route("**/admin/api/users?**", (route) =>
    route.fulfill({
      json: {
        users: [{ id: 1, username: "alice", email, is_active: true }],
        total: 1,
      },
    }),
  );
  await openAdmin(page, "用户");
  await expect(page.getByText(email)).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(
      page.getByRole("button", { name: "打开导航", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".admin-more")).toBeInViewport();
    expect(
      await page
        .locator(".admin-records")
        .evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
  }
});

test("全局搜索展示完整仓库名和所有者，键盘可以进入仓库管理", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  await page.route("**/admin/api/search?**", (route) =>
    route.fulfill(designFixture(new URL(route.request().url()), "GET")),
  );
  await openAdmin(page, "用户");
  await expect(page.locator(".admin-users-table")).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCSS("width", "864px");
  await expect(dialog).toHaveCSS("height", "600px");
  const query = dialog.locator("input");
  await expect(query).toBeFocused();
  await query.fill("kohaku");
  await expect(
    dialog.getByText("kohaku/Kohaku-7B", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText(/model\s*•\s*kohaku/).first()).toBeVisible();
  await expect(dialog.getByRole("list", { name: "搜索结果" })).toHaveClass(/mi-content-list/);
  const current = dialog.locator('.global-search-row [aria-current="true"]');
  await expect(current).toHaveCSS("height", "60px");
  await query.press("ArrowDown");
  await expect(current).toContainText("仓库");
  await expect(query).toBeFocused();
  await query.press("Enter");
  await expect(page).toHaveURL(/\/admin\/repositories$/);
});
