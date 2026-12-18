import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

async function openDashboard(page: Page) {
  await page.goto("/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("fixture");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("heading", { name: "总览" })).toBeVisible();
}

test("三种趋势切换复用当前周期，切换日期时忽略过期响应", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const day = "2026-11-20";
  await page.clock.setFixedTime(new Date(day + "T09:00:00Z"));
  const requested: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/admin/api/stats/timeseries?**", async (route) => {
    const days = Number(
      new URL(route.request().url()).searchParams.get("days"),
    );
    requested.push(days);
    if (days === 7 && requested.length === 2) await gate;
    await route.fulfill({
      json: {
        commits_by_day: { [day]: days },
        repositories_by_day: { [day]: { model: 3, dataset: 4, space: 1 } },
        users_by_day: { [day]: 1 },
      },
    });
  });
  await openDashboard(page);
  await expect(page.locator(".mi-topbar")).toHaveCSS(
    "border-bottom-width",
    "0px",
  );
  for (const section of await page.locator(".dashboard-section").all()) {
    await expect(section).toHaveCSS("border-top-width", "0px");
  }
  const tabs = page.getByRole("tablist", { name: "活动类型" });
  const range = (n: number) =>
    page.getByRole("button", { name: "近 " + n + " 天", exact: true });
  await expect(page.locator(".mc-time-series")).toHaveAccessibleName(
    /30 次提交/,
  );
  await range(7).click();
  await expect.poll(() => requested.length).toBe(2);
  await range(90).click();
  await expect(page.locator(".mc-time-series")).toHaveAccessibleName(
    /90 次提交/,
  );
  const late = page.waitForResponse(/timeseries\?days=7/);
  release();
  await late;
  for (const n of [90, 7, 30]) {
    await range(n).click();
    await expect(page.locator(".mc-time-series")).toHaveAccessibleName(
      new RegExp(n + " 次提交"),
    );
    await tabs.getByRole("tab", { name: "仓库创建" }).click();
    await expect(page.locator(".mc-time-series")).toHaveAccessibleName(
      /8 个新仓库/,
    );
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".mc-time-series")).toHaveAccessibleName(
      /1 名新增用户/,
    );
    await page.keyboard.press("Home");
    await expect(tabs.getByRole("tab", { name: "提交活动" })).toBeFocused();
  }
  expect(requested).toEqual([30, 7, 90, 7, 30]);
});

test("超额提醒前置，统计失败可以单独重试，空趋势不绘制折线", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  let attempts = 0;
  await page.route("**/admin/api/stats/detailed", (route) =>
    ++attempts === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fallback(),
  );
  await page.route("**/admin/api/quota/overview", (route) =>
    route.fulfill({
      json: {
        users_over_quota: [
          { username: "alice", private_percentage: 102, public_percentage: 0 },
        ],
        repos_over_quota: [],
        top_consumers: [],
        system_storage: {},
      },
    }),
  );
  await openDashboard(page);
  await expect(page.getByText("1 个用户超出配额")).toBeVisible();
  await expect(page.getByText(/没有提交活动记录/)).toBeVisible();
  await expect(page.locator(".mc-time-series")).toHaveCount(0);
  await expect(page.locator(".admin-stat")).toHaveCount(0);
  await page.getByRole("button", { name: "重试站点统计" }).click();
  await expect(page.locator(".admin-stat")).toHaveCount(3);
  await page.getByRole("link", { name: "查看详情" }).click();
  await expect(page).toHaveURL(/\/admin\/QuotaOverview$/);
});
