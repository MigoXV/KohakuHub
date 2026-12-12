import { expect, test } from "./fixtures";

test("text differences reset old and new line numbers for every hunk", async ({
  page,
  errors,
}) => {
  void errors;
  const path = "/models/alice/demo/commit/abc12345";
  await page.route("**/api" + path, (route) =>
    route.fulfill({
      json: { message: "同步标签", commit_id: "abc12345", author: "alice" },
    }),
  );
  await page.route("**/api" + path + "/diff", (route) =>
    route.fulfill({
      json: {
        files: [
          {
            path: "labels.txt",
            type: "changed",
            diff: "--- a/labels.txt\n+++ b/labels.txt\n@@ -1,2 +1,3 @@\n same\n---removed\n+++added\n+new\n@@ -30 +31 @@\n rest\n",
          },
        ],
      },
    }),
  );
  await page.goto(path);
  const rows = page.locator(".diff-line");
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(1)).toHaveClass(/diff-deletion/);
  await expect(rows.nth(2)).toHaveClass(/diff-addition/);
  await expect(rows.nth(1).locator("span")).toHaveText(["2", "", "---removed"]);
  await expect(rows.nth(4).locator("span")).toHaveText(["30", "31", "rest"]);
  await expect(page.getByRole("link", { name: /浏览此版本/ })).toHaveAttribute(
    "href",
    "/models/alice/demo/tree/abc12345",
  );
  await expect(page.getByRole("button", { name: "重置到此状态" })).toHaveCount(
    0,
  );
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
