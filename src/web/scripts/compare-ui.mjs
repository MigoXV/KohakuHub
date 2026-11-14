import { chromium } from "@playwright/test";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
import { designFixture, designTime } from "../e2e/design-fixtures.ts";

const base = process.env.KOHAKU_WEB_TEST_URL || "http://127.0.0.1:5173";
const output = resolve(
  process.env.KOHAKU_VISUAL_OUTPUT || "../../.impeccable/review",
);
const browser = await chromium.launch();
await mkdir(output, { recursive: true });
const report = [];
async function capture(page, name, { width = 1440, height = 900 } = {}) {
  await page.setViewportSize({ width, height });
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator(".el-loading-mask")
    .waitFor({ state: "detached" })
    .catch(() => {});
  await page
    .locator(".el-message")
    .first()
    .waitFor({ state: "detached" })
    .catch(() => {});
  await page.mouse.move(0, height - 1);
  await page.evaluate(() => window.scrollTo(0, 0));
  const state = await page.evaluate(() => ({
    url: location.pathname + location.search,
    heading: document.querySelector("h1")?.textContent?.trim(),
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    pageError: document.body.innerText.includes("Unable to load this page"),
    background: getComputedStyle(document.body).backgroundColor,
    font: getComputedStyle(document.body).fontFamily,
  }));
  if (state.overflow || state.pageError)
    throw new Error(`${name}: ${JSON.stringify(state)}`);
  await page.screenshot({
    path: resolve(output, `${name}.png`),
    fullPage: true,
    animations: "disabled",
  });
  report.push({ name, width, height, ...state });
  console.log(name, state.heading || "");
}
const front = [
  ["home", "/", 1057],
  ["models", "/models"],
  ["datasets", "/datasets"],
  ["spaces", "/spaces"],
  ["repository", "/models/kohaku/Kohaku-7B"],
  ["files", "/models/kohaku/Kohaku-7B/tree/main"],
  ["upload", "/models/kohaku/Kohaku-7B/upload/main"],
  ["metadata", "/models/kohaku/Kohaku-7B?tab=metadata"],
  ["repository-settings", "/models/kohaku/Kohaku-7B/settings", 821],
  ["account", "/settings", 904],
  ["user", "/kohaku"],
  ["organization", "/organizations/KohakuLab"],
  ["organization-settings", "/organizations/KohakuLab/settings"],
  ["docs", "/docs", 1438],
  ["login", "/login"],
  ["register", "/register"],
];
try {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await context.addInitScript((t) => localStorage.setItem("theme", t), theme);
    const page = await context.newPage();
    page.on("pageerror", (error) => {
      report.push({ name: `${theme}-runtime-error`, error: error.message });
    });
    await page.clock.setFixedTime(designTime);
    await page.route(/\/(api\/|admin\/api\/|org\/)|\/resolve\//, (route) =>
      route.fulfill(
        designFixture(new URL(route.request().url()), route.request().method()),
      ),
    );
    for (const [name, path, height] of front) {
      await page.goto(base + path);
      await capture(page, `${theme}-${name}`, { height: height || 900 });
      if (name === "organization-settings") {
        await page.getByRole("tab", { name: "成员", exact: true }).click();
        await capture(page, `${theme}-organization-members`);
      }
      if (name === "account")
        for (const [tab, label] of [
          ["external", "外部令牌"],
          ["api", "API 令牌"],
        ]) {
          await page.getByRole("tab", { name: label, exact: true }).click();
          await capture(page, `${theme}-account-${tab}`);
        }
    }
    for (const [name, path, height] of [
      ["home", "/", 1430],
      ["models", "/models", 1020],
      ["repository", "/models/kohaku/Kohaku-7B", 844],
      ["account", "/settings", 844],
    ]) {
      await page.setViewportSize({ width: 390, height });
      await page.goto(base + path);
      await capture(page, `${theme}-mobile-${name}`, { width: 390, height });
    }
    for (const width of [320, 768]) {
      await page.goto(base + "/models");
      await capture(page, `${theme}-models-${width}`, { width, height: 900 });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + "/admin/login");
    await capture(page, `${theme}-admin-login`, { height: 1000 });
    await page.getByPlaceholder("管理员令牌").fill("design-capture-token");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.waitForURL(/\/admin\/?$/);
    const admin = [
      ["overview", "总览", "总览"],
      ["users", "用户", "用户"],
      ["repositories", "仓库", "仓库"],
      ["storage", "存储", "S3 存储"],
      ["quota", "配额", "存储配额"],
      ["invitations", "邀请", "邀请"],
      ["fallback", "回退源", "回退源"],
      ["database", "数据库", "数据库查询"],
      ["commits", "提交", "提交"],
    ];
    for (const [name, label, heading] of admin) {
      await page
        .getByRole("navigation", { name: "管理导航" })
        .getByRole("link", { name: label, exact: true })
        .click();
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      await capture(page, `${theme}-admin-${name}`);
      if (name === "users") {
        await page
          .locator("main")
          .getByRole("button", { name: "创建用户", exact: true })
          .click();
        await capture(page, `${theme}-admin-user-dialog`);
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "取消", exact: true })
          .click();
      }
      if (name === "fallback") {
        await page
          .getByRole("button", { name: "添加来源", exact: true })
          .click();
        await capture(page, `${theme}-admin-fallback-dialog`);
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "取消", exact: true })
          .click();
      }
    }
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await capture(page, `${theme}-admin-search`);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "菜单", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: "用户", exact: true })
      .click();
    await page.getByRole("heading", { name: "用户", exact: true }).waitFor();
    await capture(page, `${theme}-mobile-admin-users`, {
      width: 390,
      height: 844,
    });
    await context.close();
  }
  await copyFile(
    resolve(output, "light-home.png"),
    resolve(output, "desktop.png"),
  );
  await copyFile(
    resolve(output, "light-mobile-home.png"),
    resolve(output, "mobile.png"),
  );
} finally {
  await browser.close();
  await writeFile(
    resolve(output, "capture-report.json"),
    JSON.stringify(
      {
        base,
        fixture: "e2e/design-fixtures.ts",
        fixedTime: designTime,
        report,
      },
      null,
      2,
    ),
  );
}
if (report.some((item) => item.error)) process.exitCode = 1;
console.log(output);
