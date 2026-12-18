import { test, expect } from "./fixtures";
import type { Locator } from "@playwright/test";

async function expectIndicator(strip: Locator) {
  const active = strip.locator(
    '.mi-tab-item:is([aria-current="page"],[aria-pressed="true"],[aria-selected="true"])',
  );
  await expect(active).toHaveCount(1);
  await expect(strip).toHaveCSS("border-bottom-width", "0px");
  await expect(active).toHaveCSS("border-bottom-width", "0px");
  await expect(active).toHaveCSS("font-weight", "400");
  await expect(active).toHaveCSS("font-size", "14px");
  await active.hover();
  await expect(active).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const line = await active.locator(".mi-tab-label").evaluate((label) => {
    const style = getComputedStyle(label, "::after");
    return {
      height: style.height,
      radius: style.borderRadius,
      aligned:
        Math.abs(
          parseFloat(style.width) - label.getBoundingClientRect().width,
        ) < 1,
    };
  });
  expect(line).toEqual({ height: "1px", radius: "0px", aligned: true });
}

for (const theme of ["light", "dark"]) {
  test(
    theme + " 仓库各宽度的选中线与真实链接",
    async ({ page, authenticate, errors }) => {
      void errors;
      authenticate();
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/models/alice/demo/tree/main");
      const nav = page.getByRole("navigation", { name: "仓库页签" });
      const files = nav.getByRole("link", { name: "文件" });
      await expect(files).toHaveAttribute("aria-current", "page");
      await expect(files).toHaveAttribute(
        "href",
        "/models/alice/demo/tree/main",
      );
      await expect(nav.locator(".mi-tab-list")).toHaveCSS("gap", "20px");
      await expect(nav.locator(".mi-button")).toHaveCount(0);
      for (const width of [1440, 1024, 390, 320]) {
        await page.setViewportSize({ width, height: 860 });
        await expectIndicator(nav);
        await expect(nav.locator(".mi-tab-list")).toHaveCSS(
          "border-bottom-width",
          "0px",
        );
        expect(
          await nav.evaluate((el) => el.getBoundingClientRect().right),
        ).toBeLessThanOrEqual(width);
      }
      const meta = nav.getByRole("link", { name: "元数据" });
      await meta.click();
      await expect(page).toHaveURL(/\?tab=metadata$/);
      await expect(meta).toHaveAttribute("aria-current", "page");
      await page.goBack();
      await expect(files).toHaveAttribute("aria-current", "page");
    },
  );
}

test("个人、组织和合集共用页签指示线", async ({
  page,
  authenticate,
  errors,
}) => {
  void errors;
  authenticate();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/org/alice?*", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  for (const [path, name] of [
    ["/alice/models", "资源导航"],
    ["/organizations/team/settings", "组织功能"],
  ]) {
    await page.goto(path);
    const nav = page.getByRole("navigation", { name });
    await expectIndicator(nav);
    await expect(nav.locator("[aria-current]")).toHaveAttribute("href", path);
  }
  await page.goto("/collections");
  const scope = page.getByRole("group", { name: "合集范围" });
  await expectIndicator(scope);
  await scope.getByRole("button", { name: "我管理的" }).click();
  await expect(scope.getByRole("button", { name: "我管理的" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expectIndicator(scope);
});
