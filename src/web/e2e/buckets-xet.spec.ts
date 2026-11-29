import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const endpoint = process.env.KOHAKU_XET_BROWSER_URL;

test.skip(!endpoint, "需要独立 Shardline 验证实例");

test("通过浏览器创建 Bucket，上传、下载和删除文件", async ({ page }) => {
  const base = endpoint!;
  const username = `xetweb${randomUUID().replaceAll("-", "").slice(0, 10)}`;
  const password = `XetTest-a9-${randomUUID()}`;
  const account = { username, password };
  const bucket = "xet-browser";
  const apiPath = `${base}/api/buckets/${username}/${bucket}`;

  expect(
    (
      await page.request.post(`${base}/api/auth/register`, {
        data: { ...account, email: `${username}@example.com` },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (await page.request.post(`${base}/api/auth/login`, { data: account })).ok(),
  ).toBe(true);
  try {
    await page.goto(`${base}/buckets`);
    await page.getByRole("button", { name: "新建存储桶" }).click();
    await page.getByLabel("桶名称").fill(bucket);
    await page.getByRole("button", { name: "创建", exact: true }).click();
    await expect(page.getByText("这个目录还没有文件。")).toBeVisible();

    const source = Buffer.from("Browser Xet upload and download");
    const secure = await page.evaluate(() => window.isSecureContext);
    const publication = page.waitForResponse(
      (response) =>
        response.request().method() === (secure ? "POST" : "PUT") &&
        new URL(response.url()).pathname ===
          new URL(apiPath + (secure ? "/batch" : "/upload/payload.txt"))
            .pathname &&
        response.ok(),
    );
    await page.getByLabel("上传文件").setInputFiles({
      name: "payload.txt",
      mimeType: "text/plain",
      buffer: source,
    });
    await publication;
    await page
      .getByRole("button", { name: "payload.txt", exact: true })
      .click();
    const detail = page.getByRole("complementary", { name: "对象详情" });
    const downloading = page.waitForEvent("download");
    await detail.getByRole("link", { name: "下载", exact: true }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe("payload.txt");
    expect(await readFile(await download.path())).toEqual(source);
    await detail.getByRole("button", { name: "删除", exact: true }).click();
    await page.getByRole("button", { name: "确认", exact: true }).click();
    await expect(page.getByText("这个目录还没有文件。")).toBeVisible();
  } finally {
    await page.request.delete(apiPath);
  }
});
