import { test, expect } from "@playwright/test";
import fs from "node:fs";
const file = process.env.HF_VERIFY_SERVER_ENV;
test.skip(!file, "需要显式指定隔离服务配置文件");
test.use({ trace: "off" });
test("运维工作空间保持顶栏，并读取当前服务状态", async ({ page }) => {
  const settings = file ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/login");
  await page
    .getByPlaceholder("管理员令牌")
    .fill(settings.KOHAKU_HUB_ADMIN_SECRET_TOKEN);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page
    .getByRole("navigation", { name: "管理导航" })
    .getByRole("link", { name: "运行与凭据" })
    .click();
  await expect(
    page.getByRole("heading", { name: "运行与凭据", exact: true }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "运维功能" });
  for (const label of [
    "L2 缓存",
    "会话",
    "访问令牌",
    "SSH 公钥",
    "存储恢复",
    "依赖健康",
  ]) {
    const button = nav.getByRole("button", { name: label, exact: true });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "刷新", exact: true }),
    ).toBeEnabled();
    await expect(nav).toBeVisible();
  }
  expect(errors).toEqual([]);
});
