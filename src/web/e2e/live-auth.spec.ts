import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test.use({ trace: "off", screenshot: "off" });

test("真实会话、令牌、上传与后台仓库查询", async ({ page, request }) => {
  test.skip(
    process.env.KOHAKU_WEB_LIVE !== "1",
    "Requires an isolated FastAPI instance with a disposable database",
  );
  test.setTimeout(60_000);
  const username = `browser-${Date.now()}`;
  const response = await request.post("/api/auth/register", {
    data: {
      username,
      email: `${username}@example.com`,
      password: "Testing-React-123",
    },
  });
  expect(response.ok()).toBeTruthy();
  await page.goto("/login");
  await page.getByPlaceholder("请输入用户名").fill(username);
  await page.getByPlaceholder("请输入密码").fill("Testing-React-123");
  await page.getByPlaceholder("请输入密码").press("Enter");
  await expect(
    page.getByRole("banner").getByRole("button", { name: "账户", exact: true }),
  ).toBeVisible();
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "账户设置", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByRole("button", { name: "账户", exact: true }),
  ).toBeVisible();
  const me = await page.request.get("/api/auth/me");
  expect((await me.json()).username).toBe(username);

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("tab", { name: "API 令牌" }).click();
  await page.getByLabel("令牌名称").fill("浏览器验收");
  const tokenResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/auth/tokens/create"),
  );
  await page.getByRole("button", { name: "创建令牌" }).click();
  const tokenResult = await tokenResponse;
  expect(tokenResult.ok()).toBeTruthy();
  const { token, token_id } = await tokenResult.json();
  await expect(
    page.getByRole("heading", { name: "新令牌已创建" }),
  ).toBeVisible();
  expect((await page.getByLabel("新 API 令牌").inputValue()) === token).toBe(
    true,
  );
  await page.getByRole("button", { name: "复制令牌" }).click();
  await expect(page.getByText("令牌已复制", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(async (value) => {
      const matches = (await navigator.clipboard.readText()) === value;
      await navigator.clipboard.writeText("");
      return matches;
    }, token),
  ).toBe(true);
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await expect(page.getByLabel("新 API 令牌")).toHaveCount(0);
  await page.getByRole("button", { name: "撤销 浏览器验收" }).click();
  const tokenRevoked = page.waitForResponse((result) =>
    result.url().endsWith("/api/auth/tokens/" + token_id),
  );
  await page.getByRole("dialog").getByRole("button", { name: "撤销" }).click();
  expect((await tokenRevoked).ok()).toBeTruthy();
  await expect(page.getByText("暂无有效令牌", { exact: true })).toBeVisible();

  const repoName = "paper-upload";
  expect(
    (
      await page.request.post("/api/repos/create", {
        data: { name: repoName, type: "model", private: false },
      })
    ).ok(),
  ).toBeTruthy();
  const repoPage = `/models/${username}/${repoName}`;
  await page.goto(repoPage + "/upload/main");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "选择文件" }).click();
  await (
    await chooser
  ).setFiles([
    {
      name: "selected.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("selected"),
    },
    {
      name: "another.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("another"),
    },
  ]);
  const transfer = await page.evaluateHandle(() => {
    const value = new DataTransfer();
    value.items.add(
      new File(["dropped"], "dragged.txt", { type: "text/plain" }),
    );
    return value;
  });
  await page
    .locator(".upload-zone")
    .dispatchEvent("dragover", { dataTransfer: transfer });
  await expect(page.locator(".upload-zone")).toHaveClass(/is-dragover/);
  await page
    .locator(".upload-zone")
    .dispatchEvent("drop", { dataTransfer: transfer });
  await expect(
    page.getByRole("heading", { name: "待上传文件（3）" }),
  ).toBeVisible();
  const committed = page.waitForResponse(
    (result) =>
      result.url().endsWith(repoPage + "/commit/main") &&
      result.request().method() === "POST",
  );
  await page.getByRole("button", { name: "上传文件", exact: true }).click();
  expect((await committed).ok()).toBeTruthy();
  await expect(page).toHaveURL((url) => url.pathname === repoPage);
  const tree = await page.request.get("/api" + repoPage + "/tree/main");
  expect(tree.ok()).toBeTruthy();
  expect(
    (await tree.json()).map((file: { path: string }) => file.path),
  ).toEqual(
    expect.arrayContaining(["selected.txt", "another.txt", "dragged.txt"]),
  );

  if (!process.env.HF_VERIFY_SERVER_ENV) return;
  const settings = JSON.parse(
    readFileSync(process.env.HF_VERIFY_SERVER_ENV, "utf8"),
  );
  await page.goto("/admin/login");
  await page
    .getByPlaceholder("管理员令牌")
    .fill(settings.KOHAKU_HUB_ADMIN_SECRET_TOKEN);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page
    .getByRole("navigation", { name: "管理导航" })
    .getByRole("link", { name: "仓库", exact: true })
    .click();
  await page.getByLabel("命名空间", { exact: true }).fill(username);
  await page.getByRole("combobox", { name: "仓库类型" }).click();
  await page.getByRole("option", { name: "模型", exact: true }).click();
  const filtered = page.waitForResponse((result) => {
    const url = new URL(result.url());
    return (
      url.pathname === "/admin/api/repositories" &&
      url.searchParams.get("namespace") === username &&
      url.searchParams.get("repo_type") === "model"
    );
  });
  await page.getByRole("button", { name: "应用", exact: true }).click();
  expect((await filtered).ok()).toBeTruthy();
  await expect(page.getByText("共 1 个仓库", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "查看详情" }).click();
  const details = page.getByRole("dialog", { name: username + "/" + repoName });
  await expect(details).toBeVisible();
  await details.getByRole("tab", { name: "文件", exact: true }).click();
  await expect(details.getByText("dragged.txt", { exact: true })).toBeVisible();
  await details.getByRole("tab", { name: "提交", exact: true }).click();
  await expect(
    details.getByText("Upload files via web interface", { exact: true }),
  ).toBeVisible();
  await details.getByRole("tab", { name: "存储", exact: true }).click();
  await expect(
    details.getByRole("heading", { name: "存储明细" }),
  ).toBeVisible();
  await details.getByRole("tab", { name: "操作", exact: true }).click();
  await details.getByRole("button", { name: "删除仓库" }).click();
  const confirmation = page.getByRole("alertdialog", { name: "确认删除" });
  await expect(confirmation).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirmation).toHaveCount(0);
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
});
