import astra from "../e2e/astra-routes.json" with { type: "json" };
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  designFixture,
  designTime,
  designTokens,
} from "../e2e/design-fixtures.ts";

const base = process.env.KOHAKU_WEB_TEST_URL || "http://127.0.0.1:5173";
const output = resolve(
  process.env.KOHAKU_VISUAL_OUTPUT || "../../.impeccable/review",
);
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const references = {
  home: ["6:3", "6:354"],
  "mobile-home": ["6:705", "6:1034"],
  models: ["186:12612", "186:12798"],
  "mobile-models": ["186:14626", "186:14787"],
  "desktop-login": ["209:1254", "209:1326"],
  "mobile-login": ["209:1398", "209:1446"],
  register: ["209:2606", "209:2686"],
  "login-error": ["6:6137", "6:6246"],
  "register-error": ["6:6355", "6:6474"],
  upload: ["209:1494", "209:1556"],
  "account-api": ["209:1618", "209:1694"],
  "account-created": ["209:1770", "209:1851"],
  "organization-members": ["209:1932", "209:2019"],
  "organization-invite": ["10:12695", "10:12972"],
  "repository-settings": ["186:13664", "186:13770"],
  "dataset-sql": ["186:13876", "186:14070"],
  diff: ["11:15059", "11:15254"],
  "admin-login": ["12:24883", "12:24915"],
  "admin-overview": ["12:24947", "12:25287"],
  "admin-users": ["186:13378", "186:13521"],
  "admin-user-dialog": ["186:14264", "186:14445"],
  "admin-repositories": ["209:2106", "209:2356"],
  "admin-repo-overview": ["12:30113", "12:33332"],
  "admin-repo-files": ["12:30734", "12:31421"],
  "admin-repo-commits": ["12:33859", "12:34385"],
  "admin-repo-storage": ["12:34911", "12:35438"],
  "admin-repo-actions": ["12:32108", "12:32720"],
};

const astraMode = process.argv.includes("--astra");
const browser = await chromium.launch();
await mkdir(output, { recursive: true });
const report = [];

async function capture(page, theme, state) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".el-loading-mask").first().waitFor({ state: "detached" });
  await page.locator(".el-message").first().waitFor({ state: "detached" });
  await page.mouse.move(0, page.viewportSize().height - 1);
  const metrics = await page.evaluate(() => {
    const topBar = document.querySelector(".paper-header");
    return {
      route: location.pathname + location.search,
      heading: document.querySelector("h1")?.textContent?.trim(),
      theme: document.documentElement.dataset.theme,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      pageError:
        !!document.querySelector("main h1") &&
        document.body.innerText.includes("无法加载此页面"),
      background: getComputedStyle(document.body).backgroundColor,
      header: topBar && {
        height: topBar.getBoundingClientRect().height,
        inlineSearch: !!topBar.querySelector(".paper-inline-search"),
        background: getComputedStyle(topBar).backgroundColor,
      },
    };
  });
  const name = theme + "-" + state;
  const screenshot = name + ".png";
  await page.screenshot({
    path: resolve(output, screenshot),
    fullPage: true,
    animations: "disabled",
  });
  const node = astraMode
    ? astra.states.find((ref) => ref.name === state)[theme]
    : references[state]?.[theme === "light" ? 0 : 1];
  report.push({ name, ...page.viewportSize(), screenshot, node, ...metrics });
  console.log(
    name + (metrics.overflow || metrics.pageError ? " [检查失败]" : ""),
  );
}

async function captureRoute(page, theme, state, path, viewport = desktop) {
  await page.setViewportSize(viewport);
  await page.goto(base + path);
  await capture(page, theme, state);
}

async function session(theme, authenticated) {
  const context = await browser.newContext({
    viewport: desktop,
    reducedMotion: "reduce",
    timezoneId: "UTC",
  });
  await context.addInitScript(
    (value) => localStorage.setItem("theme", value),
    theme,
  );
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const trackError = (error) =>
    report.push({
      name: theme + "-runtime-error",
      error: error.message,
      route: new URL(page.url()).pathname,
    });
  page.on("pageerror", trackError);
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /Page failed to render|TypeError|ReferenceError/.test(message.text())
    )
      trackError(new Error(message.text()));
  });
  await page.clock.setFixedTime(designTime);
  // Small swatches exercise the embedded PNG path without remote media.
  const thumbnails = await page.evaluate(() =>
    ["#96836e", "#859a9e", "#849267", "#ae9781"].map((color, i) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = "#ffffff88";
      ctx.font = "24px monospace";
      ctx.fillText("0" + (i + 1), 18, 40);
      return canvas.toDataURL();
    }),
  );
  let createdToken;
  await page.route(
    (url) =>
      /(?:^\/(?:api|admin\/api|org)(?:\/|$)|\/resolve\/)/.test(url.pathname),
    (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (
        url.pathname === "/api/auth/tokens/create" &&
        request.method() === "POST"
      ) {
        createdToken = {
          id: 2,
          name: request.postDataJSON().name,
          created_at: designTime.toISOString(),
        };
        return route.fulfill({
          json: {
            success: true,
            token_id: createdToken.id,
            token: "kh_visual_fixture_only",
          },
        });
      }
      if (url.pathname === "/api/auth/tokens" && createdToken)
        return route.fulfill({
          json: { tokens: [...designTokens, createdToken] },
        });
      return route.fulfill(
        designFixture(
          url,
          request.method(),
          authenticated,
          url.pathname.endsWith("/rows") && request.postData()
            ? request.postDataJSON()
            : undefined,
          thumbnails,
        ),
      );
    },
  );
  return page;
}

async function captureAuth(theme) {
  const page = await session(theme, false);
  await captureRoute(page, theme, "desktop-login", "/login");
  await page
    .locator("main")
    .getByRole("button", { name: "登录", exact: true })
    .click();
  await page.getByText("请输入用户名", { exact: true }).waitFor();
  await capture(page, theme, "login-error");
  await captureRoute(page, theme, "register", "/register");
  await page
    .locator("main")
    .getByRole("button", { name: "注册", exact: true })
    .click();
  await page.getByText("请输入邮箱", { exact: true }).waitFor();
  await capture(page, theme, "register-error");
  await captureRoute(page, theme, "mobile-login", "/login", mobile);
  await page.getByRole("button", { name: "菜单", exact: true }).click();
  await capture(page, theme, "mobile-menu");
  await page.keyboard.press("Escape");
  await captureRoute(page, theme, "short-mobile-login", "/login", {
    width: 360,
    height: 640,
  });
  await page.context().close();
}

async function captureFront(theme, page) {
  await captureRoute(page, theme, "mobile-home", "/", mobile);
  const front = [
    ["home", "/"],
    ["models", "/models"],
    ["datasets", "/datasets"],
    ["spaces", "/spaces"],
    ["user", "/kohaku"],
    ["user-models", "/kohaku/models"],
    ["user-storage", "/kohaku/storage"],
    ["new-repository", "/new"],
    ["repository", "/models/kohaku/Kohaku-7B"],
    ["metadata", "/models/kohaku/Kohaku-7B?tab=metadata"],
    ["files", "/models/kohaku/Kohaku-7B/tree/main"],
    ["file-preview", "/models/kohaku/Kohaku-7B/blob/main/config.json"],
    ["file-editor", "/models/kohaku/Kohaku-7B/edit/main/config.json"],
    ["commits", "/models/kohaku/Kohaku-7B/commits/main"],
    ["diff", "/models/kohaku/Kohaku-7B/commit/a1b2c3d"],
    ["repository-settings", "/models/kohaku/Kohaku-7B/settings"],
    ["upload", "/models/kohaku/Kohaku-7B/upload/main"],
    ["organization-directory", "/organizations"],
    ["organization-create", "/organizations/new"],
    ["organization", "/organizations/KohakuLab"],
    ["organization-settings", "/organizations/KohakuLab/settings"],
    ["organization-members", "/organizations/KohakuLab/members"],
    ["organization-invitations", "/organizations/KohakuLab/invitations"],
    ["account", "/settings"],
    ["docs", "/docs"],
    ["documentation", "/docs/getting-started"],
    ["about", "/about"],
    ["terms", "/terms"],
    ["privacy", "/privacy"],
  ];
  for (const [state, path] of front) {
    await captureRoute(page, theme, state, path);
    if (state === "diff") {
      await page.locator(".diff-addition").first().waitFor();
      await capture(page, theme, "expanded-diff");
    }
    if (state === "organization-members") {
      await page.getByRole("button", { name: "邀请成员", exact: true }).click();
      await capture(page, theme, "organization-invite");
      await page.keyboard.press("Escape");
    }
    if (state === "account") {
      await page.getByRole("tab", { name: "外部令牌" }).click();
      await capture(page, theme, "account-external");
      await page.getByRole("tab", { name: "API 令牌" }).click();
      await capture(page, theme, "account-api");
      await page.getByLabel("令牌名称").fill("截图验收");
      await page.getByRole("button", { name: "创建令牌", exact: true }).click();
      await page.getByRole("heading", { name: "新令牌已创建" }).waitFor();
      await capture(page, theme, "account-created");
      await page.setViewportSize(mobile);
      await capture(page, theme, "mobile-account-created");
    }
  }
  await captureRoute(
    page,
    theme,
    "dataset-viewer",
    "/datasets/kohaku/Kohaku-Corpus?tab=viewer",
  );
  await page
    .getByText("An open sample for machine learning research.", { exact: true })
    .first()
    .waitFor();
  await page.getByLabel("SQL 查询").fill("SELECT * FROM dataset LIMIT 10");
  const sql = page.waitForResponse((response) =>
    response.url().endsWith("/api/dataset-viewer/kohaku/Kohaku-Corpus/rows"),
  );
  await page.getByRole("button", { name: "运行查询", exact: true }).click();
  if (!(await sql).ok()) throw new Error("数据集 SQL 预览请求失败");
  await capture(page, theme, "dataset-sql");
  for (const [state, path, viewport] of [
    ["mobile-home", "/", mobile],
    ["mobile-models", "/models", mobile],
    ["tiny-models", "/models", { width: 320, height: 640 }],
    ["tablet-models", "/models", { width: 768, height: 900 }],
    ["mobile-upload", "/models/kohaku/Kohaku-7B/upload/main", mobile],
    ["mobile-members", "/organizations/KohakuLab/members", mobile],
    [
      "wide-repository",
      "/models/kohaku/Kohaku-7B",
      { width: 1920, height: 1080 },
    ],
  ]) {
    await captureRoute(page, theme, state, path, viewport);
    if (state === "mobile-upload") {
      await page.locator('input[type="file"]').setInputFiles([
        {
          name: "research-results-with-a-long-name-for-the-upload-list.md",
          mimeType: "text/markdown",
          buffer: Buffer.from("# Fixture"),
        },
        {
          name: "notes.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Fixture notes"),
        },
      ]);
      await capture(page, theme, "mobile-upload-selected");
    }
  }
}

async function captureAdmin(theme, page) {
  await captureRoute(page, theme, "admin-login", "/admin/login");
  await page.getByPlaceholder("管理员令牌").fill("fixture-only-token");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL(/\/admin\/?$/);
  await capture(page, theme, "admin-overview");
  const menu = page.getByRole("navigation", { name: "管理导航" });
  for (const [state, nav, heading] of [
    ["users", "用户", "用户"],
    ["repositories", "仓库", "仓库"],
    ["storage", "存储", "S3 存储"],
    ["quota", "配额", "存储配额"],
    ["invitations", "邀请", "邀请"],
    ["fallback", "回退源", "回退源"],
    ["database", "数据库", "数据库查询"],
    ["commits", "提交", "提交"],
    ["operations", "运行与凭据", "运行与凭据"],
  ]) {
    await menu.getByRole("link", { name: nav, exact: true }).click();
    await page
      .locator("main")
      .getByRole("heading", { name: heading, exact: true })
      .waitFor();
    await capture(page, theme, "admin-" + state);
    if (state === "users") {
      await page
        .locator("main")
        .getByRole("button", { name: "创建用户", exact: true })
        .click();
      await capture(page, theme, "admin-user-dialog");
      await page.keyboard.press("Escape");
    }
    if (state === "repositories") {
      const row = page.getByRole("row", { name: /kohaku\/Kohaku-7B/ });
      await row.getByRole("button", { name: "查看详情", exact: true }).click();
      const details = page.getByRole("dialog");
      await details.waitFor();
      await capture(page, theme, "admin-repo-overview");
      for (const [state, label] of [
        ["files", "文件"],
        ["commits", "提交"],
        ["storage", "存储"],
        ["actions", "操作"],
      ]) {
        await details.getByRole("tab", { name: label, exact: true }).click();
        await capture(page, theme, "admin-repo-" + state);
      }
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 1099, height: 720 });
      await capture(page, theme, "admin-breakpoint");
      await page.setViewportSize(desktop);
    }
  }
  await page
    .locator("header")
    .getByRole("button", { name: "搜索", exact: true })
    .click();
  await capture(page, theme, "admin-search");
  await page.keyboard.press("Escape");
  await page.setViewportSize(mobile);
  await page.getByRole("button", { name: "菜单", exact: true }).click();
  await capture(page, theme, "mobile-admin-menu");
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "仓库", exact: true })
    .click();
  await page
    .locator("main")
    .getByRole("heading", { name: "仓库", exact: true })
    .waitFor();
  await capture(page, theme, "mobile-admin-repositories");
}

async function captureAstra(page, theme) {
  for (const { name, route, width, height } of astra.states) {
    await page.setViewportSize({ width, height });
    await page.goto(base + route);
    await page.waitForLoadState("networkidle");
    if (name === "clone" || name === "duplicate") {
      await page.getByRole("button", { name: "克隆与下载" }).click();
      if (name === "duplicate")
        await page.getByRole("button", { name: "复制到新仓库" }).click();
      await page.getByRole("dialog").waitFor();
    } else if (name === "workbench" || name === "mobile-sql") {
      if (name === "mobile-sql")
        await page.getByRole("button", { name: "SQL 查询" }).click();
      await page
        .getByRole("textbox", { name: "SQL 查询" })
        .fill(
          "SELECT label,\n  COUNT(*) AS total\nFROM dataset\nGROUP BY label\nORDER BY total DESC",
        );
      await page.getByRole("button", { name: "运行查询" }).click();
      await page.locator(".dataset-sql-results tbody tr").first().waitFor();
    } else if (name === "commit") {
      await page.locator(".diff-addition").first().waitFor();
    } else if (name === "dataset" || name === "mobile-overview") {
      await page.locator(".dataset-table-scroll tbody tr").first().waitFor();
    } else if (
      ["datasets", "models", "mobile-directory", "profile"].includes(name)
    ) {
      await page.locator(".repository-row").first().waitFor();
    }
    await capture(page, theme, name);
    if (!name.startsWith("mobile-")) {
      const metrics = report.at(-1);
      metrics.overflowWidths = [];
      for (const w of [
        320, 360, 390, 768, 900, 1024, 1099, 1100, 1280, 1440, 1920,
      ]) {
        await page.setViewportSize({ width: w, height: 844 });
        // The viewer updates column widths via ResizeObserver after a breakpoint.
        const fits = await page
          .waitForFunction(
            () =>
              document.documentElement.scrollWidth <= innerWidth + 1 &&
              Array.from(
                document.querySelectorAll(
                  ".hub-main,.repo-workspace,.el-dialog",
                ),
              ).every(
                (element) => element.scrollWidth <= element.clientWidth + 1,
              ),
            null,
            { timeout: 1000 },
          )
          .catch((error) => {
            if (error.name !== "TimeoutError") throw error;
            return null;
          });
        if (!fits) metrics.overflowWidths.push(w);
        else await fits.dispose();
      }
    }
  }
}

try {
  for (const theme of ["light", "dark"]) {
    if (astraMode) {
      const page = await session(theme, true);
      await captureAstra(page, theme);
      await page.context().close();
      continue;
    }
    await captureAuth(theme);
    const page = await session(theme, true);
    await captureFront(theme, page);
    await captureAdmin(theme, page);
    await page.context().close();
  }
} finally {
  await browser.close();
  await writeFile(
    resolve(output, "capture-report.json"),
    JSON.stringify(
      {
        base,
        ...(astraMode ? { fileKey: astra.fileKey } : {}),
        fixture: "e2e/design-fixtures.ts",
        fixedTime: designTime,
        report,
      },
      null,
      2,
    ) + "\n",
  );
}
if (
  report.some(
    (item) =>
      item.error ||
      item.overflow ||
      item.overflowWidths?.length ||
      item.pageError ||
      (item.header &&
        (item.header.height !==
          (item.header.inlineSearch && item.width < 1100 ? 56 : 64) ||
          item.header.background !== item.background)),
  )
)
  process.exitCode = 1;
console.log(output);
