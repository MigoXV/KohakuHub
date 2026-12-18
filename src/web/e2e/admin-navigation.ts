import { expect, type Page } from "@playwright/test";

export async function adminNavigate(page: Page, label: string) {
  const mobile = page.getByRole("button", { name: "打开导航" });
  const nav = page.getByRole("navigation", { name: "主导航" });
  await expect(mobile.or(nav).first()).toBeVisible();
  const compact = await mobile.isVisible();
  if (compact) await mobile.click();
  const group = ["提交", "存储", "配额"].includes(label)
    ? "资源"
    : ["邀请", "运行与凭据", "回退源", "数据库"].includes(label)
      ? "系统"
      : null;
  if (group) {
    const button = nav.getByRole("button", { name: group, exact: true });
    if (compact) {
      await button.click();
    } else {
      await button.hover();
      const panel = nav.getByRole("region", { name: group });
      await expect(panel).toBeVisible();
      // The links are laid out before the panel finishes expanding over the veil.
      await panel.evaluate(async (element) => {
        await Promise.all(element.getAnimations().map((animation) => animation.finished));
      });
    }
  }
  await nav.getByRole("link", { name: label, exact: true }).click();
}
