import { expect, repo, test } from "./fixtures";

test("copy dataset uses the active revision and supports an explicit public copy", async ({
  page,
  authenticate,
  errors,
}) => {
  authenticate();
  void errors;
  await page.route("**/api/whoami-v2", (route) =>
    route.fulfill({
      json: {
        id: 1,
        name: "alice",
        orgs: [
          { name: "team", role: "write" },
          { name: "read-team", role: "read" },
        ],
      },
    }),
  );
  await page.route("**/api/datasets/alice/demo", (route) =>
    route.fulfill({ json: { ...repo, private: true } }),
  );
  await page.route("**/api/datasets/alice/demo/revision/**", (route) =>
    route.fulfill({ json: { ...repo, private: true } }),
  );
  await page.route(
    /\/api\/datasets\/alice\/demo\/tree\/experiment(?:[/?]|$)/,
    (route) => route.fulfill({ json: [] }),
  );
  await page.route("**/api/datasets/team/demo-copy", (route) =>
    route.fulfill({
      json: {
        ...repo,
        id: "team/demo-copy",
        author: "team",
        name: "demo-copy",
      },
    }),
  );
  let received = 0;
  await page.route("**/api/datasets/alice/demo/duplicate", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      repository: "team/demo-copy",
      revision: "experiment",
      visibility: "public",
    });
    received += 1;
    return route.fulfill(
      received === 1
        ? { status: 409, json: { error: "同名数据集已存在" } }
        : {
            json: {
              repo_id: "team/demo-copy",
              url: "/datasets/team/demo-copy",
              filesCopyPending: false,
            },
          },
    );
  });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/datasets/alice/demo?revision=experiment");
  const trigger = page.getByRole("button", { name: "复制数据集", exact: true });
  const useDataset = page.getByRole("button", { name: "使用数据集", exact: true });
  await expect(useDataset).toHaveCSS("background-color", "rgb(159, 196, 226)");
  await expect(trigger).toHaveCSS(
    "border-top-color",
    await useDataset.evaluate((button) => getComputedStyle(button).backgroundColor),
  );
  await expect(trigger).toHaveCSS("background-color", "rgb(8, 10, 13)");
  await expect(trigger).toHaveCSS(
    "color",
    await page.locator("body").evaluate((body) => getComputedStyle(body).color),
  );
  const useBox = (await useDataset.boundingBox())!;
  const copyBox = (await trigger.boundingBox())!;
  expect(copyBox.height).toEqual(useBox.height);
  expect(copyBox.y).toEqual(useBox.y);
  expect(copyBox.x).toBeGreaterThan(useBox.x + useBox.width);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "复制数据集" });
  await expect(dialog.getByLabel("数据集名称")).toHaveValue("demo");
  await expect(dialog.getByLabel("可见性")).toHaveValue("private");
  await expect(dialog.locator("option[value='read-team']")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 390, height: 820 });
  await page.getByRole("button", { name: "切换白垣浅色主题" }).click();
  await trigger.click();
  expect((await dialog.boundingBox())!.width).toBeLessThan(390);
  await dialog.getByLabel("所有者").selectOption("team");
  await dialog.getByLabel("数据集名称").fill("demo-copy");
  await dialog.getByLabel("可见性").selectOption("public");
  await expect(dialog.getByRole("status")).toContainText(
    "任何人都可以读取和下载",
  );
  const submit = dialog.getByRole("button", { name: "复制数据集" });
  await submit.click();
  await expect(dialog.getByRole("alert")).toHaveText("同名数据集已存在");
  await expect(dialog.getByLabel("所有者")).toHaveValue("team");
  await expect(dialog.getByLabel("数据集名称")).toHaveValue("demo-copy");
  await submit.click();
  await expect(page).toHaveURL(/\/datasets\/team\/demo-copy$/);
  expect(received).toBe(2);
});
