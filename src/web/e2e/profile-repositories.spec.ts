import { expect, test } from "./fixtures";

test("个人主页从每个分类展示六个仓库并链接到对应目录", async ({
  page,
  authenticate,
  errors,
}) => {
  authenticate();
  void errors;
  await page.route("**/org/alice?*", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  const kinds = ["models", "datasets", "spaces"];
  const repos = Object.fromEntries(
    kinds.map((kind) => [
      kind,
      Array.from({ length: 7 }, (_, i) => ({ id: `alice/${kind}-${i}` })),
    ]),
  );
  await page.route("**/api/users/alice/repos*", (route) =>
    route.fulfill({ json: repos }),
  );
  await page.goto("/alice");
  const sections = page.locator(".profile-resource-section");
  await expect(sections).toHaveCount(3);
  for (const [index, kind] of kinds.entries()) {
    const section = sections.nth(index);
    await expect(section.locator(".profile-count")).toHaveText("7");
    const links = section.locator(".repository-row");
    await expect(links).toHaveCount(6);
    await expect(links.first().getByRole("link")).toHaveAttribute(
      "href",
      `/${kind}/alice/${kind}-0`,
    );
    await expect(section.locator(".profile-view-all")).toHaveAttribute(
      "href",
      "/alice/" + kind,
    );
  }
  await sections.nth(1).getByRole("link", { name: "查看全部数据集" }).click();
  await expect(page).toHaveURL(/\/alice\/datasets$/);
});
