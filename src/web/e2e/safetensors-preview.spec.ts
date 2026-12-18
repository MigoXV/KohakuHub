import { expect, test } from "./fixtures";

test("clicking a large Safetensors file previews stored and logical shapes", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const root = "/models/alice/demo";
  const path = "weights/model.safetensors";
  await page.route("**/api/models/alice/demo/tree/main?*", (route) =>
    route.fulfill({
      json: [{ type: "file", path, size: 14800000000, oid: "model" }],
    }),
  );
  await page.route("**/api/models/alice/demo/tree/main/weights?*", (route) =>
    route.fulfill({
      json: [{ type: "file", path, size: 14800000000, oid: "model" }],
    }),
  );
  await page.route(
    "**/api/models/alice/demo/safetensors-preview?*",
    (route) => {
      const query = new URL(route.request().url()).searchParams;
      expect(query.get("revision")).toBe("main");
      expect(query.get("path")).toBe(path);
      return route.fulfill({
        json: {
          revision: "test-revision",
          size: 14800000000,
          logical_parameters: 27356728560,
          metadata: { format: "pt" },
          tensors: {
            "embed_tokens.weight_packed": {
              dtype: "I32",
              shape: [248320, 640],
              data_offsets: [0, 635699200],
              logical_shape: [248320, 5120],
              logical_parameters: 1271398400,
            },
            "embed_tokens.weight_scale": {
              dtype: "BF16",
              shape: [248320, 40],
              data_offsets: [635699200, 655564800],
              logical_parameters: 0,
            },
          },
        },
      });
    },
  );
  let directWeightReads = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === root + "/resolve/main/" + path)
      directWeightReads += 1;
  });
  await page.goto(root + "/tree/main");
  await page.getByText("model.safetensors", { exact: true }).click();
  await expect(page).toHaveURL(root + "/blob/main/" + path);
  const identity = page.locator(".repo-qualified-name");
  await expect(identity.getByRole("link", { name: "alice" })).toHaveAttribute(
    "href",
    "/alice",
  );
  await expect(identity.getByRole("link", { name: "demo" })).toHaveAttribute(
    "href",
    root,
  );
  await expect(page.getByRole("navigation", { name: "仓库位置" })).toHaveCount(
    0,
  );
  const preview = page.getByRole("region", { name: "Safetensors 预览" });
  await expect(
    preview.getByText("27,356,728,560", { exact: true }),
  ).toBeVisible();
  await expect(preview.getByText("pt", { exact: true })).toBeVisible();
  const group = preview.getByRole("button", { name: /embed_tokens/ });
  await expect(group.locator(".i-carbon-chevron-right")).toBeVisible();
  await group.click();
  await expect(group.locator(".i-carbon-chevron-down")).toBeVisible();
  const packed = preview.getByRole("row").filter({ hasText: "weight_packed" });
  await expect(packed).toContainText("[248320, 640]");
  await expect(packed).toContainText("I32");
  await expect(packed).toContainText("[248320, 5120]");
  await expect(packed).toContainText("1,271,398,400");
  await expect(
    preview.getByText("weight_scale", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(directWeightReads).toBe(0);
  const filePath = page.getByRole("navigation", { name: "仓库文件路径" });
  await expect(
    filePath.getByRole("link", { name: "main", exact: true }),
  ).toHaveAttribute("href", root + "/tree/main");
  await expect(
    filePath.getByText("model.safetensors", { exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await filePath.getByRole("link", { name: "weights", exact: true }).click();
  await expect(page).toHaveURL(root + "/tree/main/weights");
  const folderPath = page.getByRole("navigation", { name: "目录路径" });
  await expect(
    folderPath.getByText("weights", { exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await folderPath.getByRole("button", { name: "根目录", exact: true }).click();
  await expect(page).toHaveURL(root + "/tree/main");
});
