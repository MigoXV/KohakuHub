import { expect, repo, test } from "./fixtures";

for (const type of ["models", "datasets", "spaces"]) {
  test(`${type} 文件和提交在桌面局部滚动，切换页签保留目录与分页`, async ({
    page,
    errors,
  }) => {
    void errors;
    const root = "/" + type + "/alice/demo";
    const files = Array.from({ length: 24 }, (_, i) => ({
      type: "file",
      path: "folder/sample-" + i + ".txt",
      size: 62,
    }));
    const commits = files.map((file, index) => ({
      id: String(index + 1).padStart(8, "0") + "f".repeat(32),
      date: "2026-10-25T09:20:30Z",
      title: file.path + " • " + "update ".repeat(30),
      parents:
        index < files.length - 1
          ? [String(index + 2).padStart(8, "0") + "f".repeat(32)]
          : [],
      author: "a".repeat(96),
    }));
    await page.route("**/api" + root, (route) => route.fulfill({ json: repo }));
    await page.route("**/api" + root + "/refs", (route) =>
      route.fulfill({ json: { branches: [], tags: [] } }),
    );
    await page.route("**/api" + root + "/tree/**", (route) =>
      route.fulfill({ json: files }),
    );
    await page.route("**/api" + root + "/commits/**", (route) => {
      const next = new URL(route.request().url());
      expect(next.searchParams.get("expand[]")).toBe("parents");
      const more = next.searchParams.has("after");
      next.searchParams.set("after", "next");
      return route.fulfill({
        json: more ? commits.slice(20) : commits.slice(0, 20),
        headers: more ? {} : { link: "<" + next.href + '>; rel="next"' },
      });
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(root + "/tree/main/folder");
    const list = page.locator(
      ".dataset-versions :is(.mc-history-scroll,.mi-file-table-container)",
    );
    const query = page.getByRole("searchbox", { name: "搜索当前目录" });
    const tabs = page.locator(".repo-tabs");
    await expect(
      page.getByRole("region", { name: "文件与版本" }),
    ).toBeVisible();
    await expect(list.locator("tbody tr").first()).toHaveCSS("height", "44px");
    await query.fill("sample");
    await list.evaluate((el) => {
      el.scrollTop = 300;
    });
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(300);
    await tabs.getByRole("link", { name: "提交记录" }).click();
    const rows = list.locator("[data-version]");
    const status = page.locator(".mc-tools [role=status]");
    await expect(status).toHaveText("20 个版本");
    await expect(rows.first().locator(".mc-rail svg")).toHaveAttribute(
      "aria-label",
      "父版本 " + commits[1].id,
    );
    await expect(rows.first()).toHaveCSS("height", "36px");
    await expect(rows.first().getByRole("link")).toHaveAttribute(
      "title",
      commits[0].title,
    );
    expect(
      await rows.evaluateAll(
        (nodes) =>
          nodes.filter(
            (n) => n.getBoundingClientRect().bottom <= window.innerHeight,
          ).length,
      ),
    ).toBeGreaterThanOrEqual(10);
    await page
      .locator(".mc-tools")
      .getByRole("button", { name: "加载更多", exact: true })
      .click();
    await expect(status).toHaveText("24 个版本");
    const heading = list.locator("thead");
    expect((await heading.boundingBox())!.y).toBeCloseTo(
      (await list.boundingBox())!.y,
      0,
    );
    await tabs.getByRole("link", { name: "文件" }).click();
    await expect(page).toHaveURL(new RegExp(root + "/tree/main/folder$"));
    await expect(query).toHaveValue("sample");
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(300);
    await tabs.getByRole("link", { name: "提交记录" }).click();
    await expect(status).toHaveText("24 个版本");
    for (const width of [1280, 1024, 900, 899, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(rows.first()).toHaveCSS(
        "height",
        width < 900 ? "68px" : "36px",
      );
      const dims = await list.evaluate((el) => [
        el.scrollHeight > el.clientHeight,
        document.documentElement.scrollHeight > innerHeight,
        document.documentElement.scrollWidth > innerWidth,
      ]);
      expect(dims).toEqual([width >= 900, width < 900, false]);
    }
  });
}
