import { expect, test } from "./fixtures";

test("text differences reset old and new line numbers for every hunk", async ({
  page,
  errors,
}) => {
  void errors;
  const path = "/models/alice/demo/commit/abc12345";
  await page.route("**/api" + path, (route) =>
    route.fulfill({
      json: {
        message: "同步标签",
        id: "abc12345",
        parents: ["ab".repeat(20)],
        author: "alice",
      },
    }),
  );
  await page.route("**/api" + path + "/diff", (route) =>
    route.fulfill({
      json: {
        parent_commit: "internal-storage-id",
        files: [
          {
            path: "labels.txt",
            type: "changed",
            diff: "--- a/labels.txt\n+++ b/labels.txt\n@@ -1,2 +1,3 @@\n same\n---removed\n+++added\n+new\n@@ -30 +31 @@\n rest\n",
          },
          {
            path: "nested/notes.txt",
            type: "added",
            diff: "@@ -0,0 +1 @@\n+new notes\n",
          },
        ],
      },
    }),
  );
  const parent = "/models/alice/demo/commit/" + "ab".repeat(20);
  await page.route("**/api" + parent, (route) =>
    route.fulfill({
      json: { id: "ab".repeat(20), parents: [], title: "初始提交" },
    }),
  );
  await page.route("**/api" + parent + "/diff", (route) =>
    route.fulfill({ json: { files: [] } }),
  );
  await page.goto(path + "?revision=dev");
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
  await expect(page.locator(".mc-detail")).toContainText("ab".repeat(20));
  await expect(page.locator(".mc-detail")).not.toContainText(
    "internal-storage-id",
  );
  const second = page.getByRole("button", { name: /nested\/notes.txt/ });
  await second.click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("new notes");
  await second.click();
  await expect(rows).toHaveCount(0);
  await page.getByRole("button", { name: /labels.txt/ }).click();
  await expect(rows).toHaveCount(5);
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page
    .locator(".mc-detail")
    .getByRole("button", { name: "ab".repeat(20) })
    .click();
  await expect(page).toHaveURL(parent + "?revision=dev");
  await expect(page.getByRole("heading", { name: "初始提交" })).toBeVisible();
  await expect(rows).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "同步标签" })).toBeVisible();
  await expect(rows).toHaveCount(5);
});
