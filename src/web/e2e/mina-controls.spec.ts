import { expect, test } from "./fixtures";

test("仓库说明中的代码复制、图表工具和提示跟随当前主题", async ({
  page,
  errors,
  authenticate,
}) => {
  void errors;
  authenticate();
  await page.route("**/api/datasets/alice/demo/readme?*", (route) =>
    route.fulfill({
      contentType: "text/plain",
      body: [
        "# 工具检查",
        "",
        "```js",
        "const value = 42;",
        "```",
        "",
        "```mermaid",
        "graph TD",
        "  Input --> Output",
        "```",
      ].join("\n"),
    }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
    });
  });
  await page.goto("/datasets/alice/demo");
  const copy = page.getByRole("button", { name: "复制代码", exact: true });
  await expect(copy).toHaveClass(/mi-button/);
  await copy.click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied",
    /const value = 42;/,
  );
  await expect(copy).toHaveText("已复制");
  const toolbar = page.getByRole("group", { name: "图表工具" });
  const zoom = toolbar.getByRole("button", { name: "放大" });
  await zoom.hover();
  await expect(page.getByRole("tooltip")).toHaveText("放大");
  await zoom.click();
  await page.getByRole("button", { name: /点击切换到深色/ }).click();
  await expect(toolbar).toHaveCount(1);
  await expect(copy).toHaveCount(1);
  await expect(toolbar.getByRole("button", { name: "重置缩放" })).toBeVisible();
});

test("二次确认通过 Mina 弹窗验证输入，取消后不发删除请求", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  authenticate();
  let deletes = 0;
  await page.route("**/api/**", (request) => {
    if (request.request().method() !== "DELETE") return request.fallback();
    deletes++;
    return request.fulfill({ status: 403, json: {} });
  });
  await page.goto("/models/alice/demo/settings");
  await page.getByRole("button", { name: "删除仓库", exact: true }).click();
  const first = page.getByRole("alertdialog", { name: "删除仓库" });
  await first.getByRole("button", { name: "删除", exact: true }).click();
  const prompt = page.getByRole("dialog", { name: "Confirm Deletion" });
  await prompt.getByRole("textbox").fill("not-demo");
  await prompt.getByRole("button", { name: "删除", exact: true }).click();
  await expect(
    prompt.getByText("Repository name does not match"),
  ).toBeVisible();
  await prompt.getByRole("button", { name: "取消" }).click();
  await expect(prompt).toHaveCount(0);
  expect(deletes).toBe(0);
});
