import { expect, test } from "./fixtures";

test("repository settings share navigation and preserve the four sections", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  authenticate();
  await page.goto("/models/alice/demo/settings");
  await expect(page.locator(".repo-tabs [aria-current]")).toHaveText("设置");
  await expect(page.getByRole("tab")).toHaveText([
    "常规",
    "分支与标签",
    "LFS 设置",
    "存储与配额",
  ]);
  const visibility = page.getByRole("heading", { name: "仓库可见性" });
  await expect(visibility).toBeVisible();
  await expect(
    page.getByRole("button", { name: "删除仓库", exact: true }),
  ).toBeVisible();
  const general = page.getByRole("tab", { name: "常规" });
  expect((await visibility.boundingBox())!.x).toBeGreaterThan(
    (await general.boundingBox())!.x + 224,
  );
  expect((await general.boundingBox())!.y).toBeCloseTo(
    (await visibility.boundingBox())!.y,
    0,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "分支与标签" }).click();
  await expect(visibility).toBeHidden();
  await general.click();
  await expect(visibility).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "概览", exact: true }).click();
  await expect(page).toHaveURL(/\/models\/alice\/demo$/);
});
