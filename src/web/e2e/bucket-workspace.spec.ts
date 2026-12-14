import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const bucketPath = "/buckets/demo/audio-samples";
const apiPath = `/api${bucketPath}`;
const firstPrefix = "samples/session-01";
const secondPrefix = "samples/session-02";
const wavPath = `${firstPrefix}/speech-001.wav`;
const metadataPath = `${firstPrefix}/metadata.csv`;
const file = (path: string, size: number) => ({
  type: "file",
  path,
  size,
  mtime: "2026-11-28T09:22:00Z",
});
const folder = (path: string) => ({ type: "directory", path });
const audio = Buffer.alloc(44 + 64_000);
audio.write("RIFF");
audio.writeUInt32LE(audio.length - 8, 4);
audio.write("WAVEfmt ", 8);
audio.writeUInt32LE(16, 16);
audio.writeUInt16LE(1, 20);
audio.writeUInt16LE(1, 22);
audio.writeUInt32LE(8000, 24);
audio.writeUInt32LE(16000, 28);
audio.writeUInt16LE(2, 32);
audio.writeUInt16LE(16, 34);
audio.write("data", 36);
audio.writeUInt32LE(audio.length - 44, 40);

async function buckets(page: Page, writable = true) {
  const first = {
    id: "demo/audio-samples",
    private: true,
    size: 20_025_344,
    totalFiles: 4,
    canWrite: writable,
    canManage: writable,
  };
  const second = { ...first, id: "demo/batch-outputs", private: false };
  const removed: string[] = [];
  await page.route("**/api/site-config", (route) =>
    route.fulfill({
      json: { site_name: "KohakuHub", buckets_enabled: true },
    }),
  );
  await page.route(
    (url) => url.pathname.startsWith("/api/buckets"),
    async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (path === "/api/buckets" || path === "/api/buckets/demo") {
        await route.fulfill({ json: [first, second] });
      } else if (path === apiPath) {
        await route.fulfill({ json: first });
      } else if (path === "/api/buckets/demo/batch-outputs") {
        await route.fulfill({ json: second });
      } else if (path === "/api/buckets/demo/batch-outputs/tree") {
        await route.fulfill({ json: [] });
      } else if (path === `${apiPath}/tree`) {
        await route.fulfill({ json: [folder("samples")] });
      } else if (path === `${apiPath}/tree/samples`) {
        await route.fulfill({
          json: [folder(firstPrefix), folder(secondPrefix)],
        });
      } else if (path === `${apiPath}/tree/${secondPrefix}`) {
        await route.fulfill({
          json: [file(`${secondPrefix}/speech-002.wav`, 2_000_000)],
        });
      } else if (path === `${apiPath}/tree/${firstPrefix}`) {
        const next = url.searchParams.has("cursor");
        const entries = next
          ? [file(`${firstPrefix}/speech-002.wav`, 10_380_576)]
          : [
              file(metadataPath, 3277),
              folder(`${firstPrefix}/review`),
              file(wavPath, 9_642_291),
            ];
        await route.fulfill({
          json: entries.filter((entry) => !removed.includes(entry.path)),
          headers: next
            ? {}
            : {
                Link: `<${url.origin}${url.pathname}?cursor=page-two>; rel="next"`,
              },
        });
      } else if (path === `${apiPath}/batch`) {
        const values = (route.request().postData() || "")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line));
        removed.push(...values.map((operation) => operation.path));
        await route.fulfill({ json: {} });
      } else
        await route.fulfill({
          status: 404,
          json: { detail: "Missing fixture" },
        });
    },
  );
  await page.route(
    (url) => url.pathname.startsWith(`${bucketPath}/resolve/`),
    (route) =>
      route.fulfill({
        headers: { "Content-Type": "audio/wav", "Accept-Ranges": "bytes" },
        body: route.request().method() === "HEAD" ? "" : audio,
      }),
  );
  return removed;
}

test("存储桶卡片、逐级目录、游标分页和批量操作", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  authenticate();
  const removed = await buckets(page);
  await page.goto("/buckets");
  await expect(page.getByRole("heading", { name: "存储桶" })).toBeVisible();
  const footer = page.getByRole("navigation", { name: "页脚导航" });
  await expect(footer).toBeVisible();
  await page.getByRole("searchbox", { name: "筛选存储桶" }).fill("audio");
  await expect(page.getByText("demo/batch-outputs")).toHaveCount(0);
  await page.getByRole("link", { name: "浏览对象" }).click();
  await expect(page.getByLabel("上传文件")).toBeEnabled();
  await expect(footer).toBeHidden();
  const path = page.getByRole("navigation", { name: "存储桶路径" });
  const switchBucket = path.getByRole("button", { name: "切换存储桶" });
  const bucketSegment = path.locator(".bucket-crumb").first();
  await expect(bucketSegment).toHaveCSS("--breadcrumb-tip", "8px");
  const more = page.getByRole("button", { name: "更多操作", exact: true });
  await more.press("ArrowDown");
  const actions = page.getByRole("menu",{name:"更多操作"});
  await expect(actions).toHaveCSS("backdrop-filter", "blur(24px)");
  await expect(actions).toHaveCSS("border-radius", "6px");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await expect(actions).toBeHidden();
  await switchBucket.click();
  await expect(
    page.getByRole("dialog",{name:"切换存储桶"}).getByRole("link", { name: "batch-outputs" }),
  ).toHaveAttribute("href", "/buckets/demo/batch-outputs");
  await switchBucket.press("Escape");
  await expect(switchBucket).toHaveAttribute("aria-expanded", "false");
  await switchBucket.click();
  await page.getByRole("dialog",{name:"切换存储桶"}).getByRole("link", { name: "batch-outputs" }).click();
  await expect(page).toHaveURL("/buckets/demo/batch-outputs");
  await expect(
    path.getByRole("button", { name: "batch-outputs", exact: true }),
  ).toBeVisible();
  await expect(bucketSegment).toHaveCSS("--breadcrumb-tip", "8px");
  await page.goBack();
  await page.getByRole("button", { name: "编辑路径" }).click();
  await page.getByLabel("对象路径").fill(firstPrefix);
  await page.getByRole("button", { name: "跳转" }).click();
  await expect(
    page.getByRole("button", { name: "speech-001.wav", exact: true }),
  ).toBeVisible();
  await path.getByRole("button", { name: "samples", exact: true }).click();
  await expect(page).toHaveURL(/prefix=samples$/);
  await page.goBack();
  await page.getByRole("button", { name: "session-01 的同级目录" }).click();
  await page.getByRole("button", { name: "session-02", exact: true }).click();
  await expect(page).toHaveURL(/prefix=samples%2Fsession-02/);
  await expect(
    page.getByRole("button", { name: "speech-002.wav", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("button", { name: "speech-001.wav", exact: true }),
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "筛选当前页对象" }).fill("speech");
  await expect(
    page.getByRole("button", { name: "metadata.csv", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "下一页", exact: true }).click();
  await expect(page.getByText("第 2 页")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "speech-002.wav", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "上一页", exact: true }).click();
  await page.getByRole("searchbox", { name: "筛选当前页对象" }).clear();
  await page.getByRole("checkbox", { name: "选择 metadata.csv" }).check();
  await page.getByRole("checkbox", { name: "选择 speech-001.wav" }).check();
  await expect(
    page.getByRole("complementary", { name: "对象详情" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "删除所选文件" }).click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "speech-001.wav", exact: true }),
  ).toHaveCount(0);
  expect(removed).toEqual([metadataPath, wavPath]);
});

test("HTTP 上传失败后显示文件名，并可重新上传", async ({
  page,
  authenticate,
}) => {
  authenticate();
  await buckets(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "isSecureContext", { value: false });
  });
  let attempts = 0;
  await page.route(`**${apiPath}/upload/${wavPath}`, (route) => {
    attempts++;
    return attempts === 1
      ? route.fulfill({
          status: 503,
          json: { detail: "Unable to upload to Xet storage" },
        })
      : route.fulfill({ json: { ok: true } });
  });
  await page.goto(`${bucketPath}?prefix=${encodeURIComponent(firstPrefix)}`);
  const input = page.getByLabel("上传文件");
  const file = {
    name: "speech-001.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("test WAV payload"),
  };
  await input.setInputFiles(file);
  await expect(page.getByRole("alert")).toHaveText(
    "上传「speech-001.wav」失败。 存储服务暂时无法完成上传，请重试。",
  );
  await input.setInputFiles(file);
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const [theme, width, height] of [
  ["light", 1280, 720],
  ["dark", 1280, 720],
  ["dark", 1920, 1000],
  ["light", 390, 844],
  ["dark", 390, 844],
] as const) {
  test(`${theme} ${width} 对象详情和只读权限`, async ({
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
    await page.setViewportSize({ width, height });
    await buckets(page, false);
    const root = process.env.KOHAKU_BUCKET_CAPTURE_DIR;
    await page.goto("/buckets");
    await expect(page.getByText("demo/audio-samples")).toBeVisible();
    const card = page
      .getByRole("listitem")
      .filter({ hasText: "demo/audio-samples" });
    const borderColor =
      theme === "dark" ? "rgb(39, 55, 70)" : "rgb(216, 220, 215)";
    await expect(card).toHaveCSS("border-top-width","1px");
    await expect(card).toHaveCSS("border-top-color",borderColor);
    if (root)
      await page.screenshot({
        path: `${root}/code-list-${theme}-${width}.png`,
      });
    await page.goto(`${bucketPath}?prefix=${encodeURIComponent(firstPrefix)}`);
    const row = page.getByRole("button", { name: /^speech-001\.wav/ });
    await expect(row).toBeVisible();
    const path = page.getByRole("navigation", { name: "存储桶路径" });
    await expect(
      path.getByRole("button", { name: "audio-samples", exact: true }),
    ).toBeVisible();
    await expect(
      path.getByRole("button", { name: "session-01", exact: true }),
    ).toHaveAttribute("aria-current", "location");
    await expect(path.locator(".bucket-crumb").last()).toHaveCSS(
      "--breadcrumb-tip",
      "8px",
    );
    await expect(
      path.getByRole("button", {
        name: "samples",
        exact: true,
        includeHidden: true,
      }),
    ).toBeVisible({ visible: width > 767 });
    await expect(page.getByLabel("上传文件")).toHaveCount(0);
    const workspace = page.locator(".bucket-objects");
    const table = page.locator(".bucket-table");
    const outer = (await workspace.boundingBox())!;
    const originalGutter = width > 767 ? Math.max(32, (width - 1152) / 2) : 16;
    const gutter = (originalGutter * 2) / 3;
    expect(outer.x).toBeCloseTo(gutter, 0);
    expect(width - outer.x - outer.width).toBeCloseTo(gutter, 0);
    const initialTable = await table.boundingBox();
    if (root)
      await page.screenshot({
        path: `${root}/code-browser-${theme}-${width}.png`,
      });
    const fileRow = page.getByRole("row").filter({ has: row });
    const clickTarget =
      width > 767 ? ".bucket-size-cell" : ".bucket-check-cell";
    await fileRow.locator(clickTarget).click({ position: { x: 2, y: 2 } });
    const side = page.getByRole("complementary", { name: "对象详情" });
    await expect(side).toBeVisible();
    await expect(side.getByText("audio/wav")).toBeVisible();
    await expect(side.getByRole("link", { name: "下载" })).toHaveAttribute(
      "href",
      `${bucketPath}/resolve/${wavPath}`,
    );
    await expect(
      side.getByRole("button", { name: "删除", exact: true }),
    ).toHaveCount(0);
    await expect(row).toBeVisible({ visible: width > 767 });
    if (width > 767) {
      expect(await table.boundingBox()).toEqual(initialTable);
      const detail = (await side.boundingBox())!;
      expect(detail.x + detail.width).toBeCloseTo(outer.x + outer.width, 0);
    }
    if (root)
      await page.screenshot({
        path: `${root}/code-detail-${theme}-${width}.png`,
      });
    await side.getByRole("button", { name: "试听", exact: true }).click();
    await expect(side.locator("audio")).toHaveAttribute(
      "src",
      `${bucketPath}/resolve/${wavPath}`,
    );
    await expect(side.getByRole("slider", { name: "播放进度" })).toBeEnabled();
    await expect(side.getByRole("button", { name: "调节音量" })).toBeVisible();
    await side.getByRole("combobox", { name: "播放速度" }).click();
  await page.getByRole("option", {name: "1.5×", exact: true}).click();
    expect(
      await side
        .locator("audio")
        .evaluate((node) => (node as HTMLAudioElement).playbackRate),
    ).toBe(1.5);
    if (root)
      await page.screenshot({
        path: `${root}/code-player-${theme}-${width}.png`,
      });
    await side.getByRole("button", { name: "关闭" }).click();
    await expect(row).toBeFocused();
    expect(await table.boundingBox()).toEqual(initialTable);
    const documentSize = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    expect(documentSize.width).toBeLessThanOrEqual(width);
    expect(documentSize.height).toBeLessThanOrEqual(height + 1);
  });
}
