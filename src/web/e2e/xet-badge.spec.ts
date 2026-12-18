import { expect, repo, test } from "./fixtures";

test("Xet badges describe the active version and its stored files", async ({
  page,
  errors,
}) => {
  void errors;
  const dataset = "/datasets/alice/demo";
  const model = "/models/alice/demo";
  const xetHash = "a".repeat(64);
  const badge = ".repo-xet-badge";
  const weightsCommit = {
    id: "weights-commit",
    title: "上传模型权重",
    date: "2026-10-25T09:20:30Z",
  };
  const folderCommit = {
    id: "folder-commit",
    title: "更新数据目录",
    date: "2026-10-26T09:20:30Z",
  };
  const nestedName = "训练 样本.parquet";
  const nestedPath = `data/${nestedName}`;
  const encodedPath = `data/${encodeURIComponent(nestedName)}`;
  let enabled = true;
  const native = (path: string) => ({
    path,
    type: "file",
    size: 5_000_000,
    ...(enabled && { xetHash }),
  });
  const readme = { path: "README.md", type: "file", size: 64 };
  const weights = () => ({
    ...native("weights.bin"),
    lastCommit: weightsCommit,
  });
  const legacy = {
    path: "legacy.bin",
    type: "file",
    size: 5_000_000,
    lfs: { oid: "b".repeat(64), size: 5_000_000 },
  };
  for (const root of [dataset, model]) {
    await page.route(`**/api${root}`, (route) =>
      route.fulfill({
        json: { ...repo, xetEnabled: enabled, hasXetFiles: enabled },
      }),
    );
    await page.route(`**/api${root}/refs`, (route) =>
      route.fulfill({
        json: {
          branches: [{ name: "main" }, { name: "plain" }, { name: "native" }],
          tags: [],
        },
      }),
    );
    await page.route(`**/api${root}/revision/*`, (route) =>
      route.fulfill({
        json: {
          xetEnabled: enabled,
          hasXetFiles: enabled && route.request().url().endsWith("/native"),
        },
      }),
    );
    await page.route(`**/api${root}/tree/**`, (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const expanded = url.searchParams.get("expand") === "true";
      if (url.searchParams.get("cursor") === "more") {
        return route.fulfill({ json: [{ ...readme, path: "notes.md" }] });
      }
      const next = new URL(url);
      next.searchParams.set("cursor", "more");
      return route.fulfill({
        headers:
          expanded && !path.endsWith("/data") && !path.endsWith("/plain")
            ? { link: `<${next.href}>; rel="next"` }
            : undefined,
        json: path.endsWith("/plain")
          ? [readme, legacy]
          : path.endsWith("/data")
            ? [{ ...native(nestedPath), lastCommit: folderCommit }]
            : [
                { path: "data", type: "directory", lastCommit: folderCommit },
                readme,
                legacy,
                weights(),
              ],
      });
    });
    await page.route(`**/api${root}/commits/*?*`, (route) =>
      route.fulfill({ json: [] }),
    );
  }

  await page.goto(`${dataset}/tree/main`);
  const tabs = page.getByRole("navigation", { name: "数据集详情" });
  const filesTab = tabs.getByRole("link", { name: "文件" });
  const table = page.getByRole("table");
  const row = (name: string) =>
    table
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name, exact: true }) });
  await expect(filesTab.locator(badge)).toHaveText("Xet");
  await expect(filesTab.locator(`${badge} > *`)).toHaveCount(0);
  await expect(table.getByRole("columnheader")).toHaveText([
    "名称",
    "最近提交",
    "大小与下载",
    "提交时间",
  ]);
  await expect(
    row("weights.bin").locator(".mi-file-size").locator(badge),
  ).toHaveText("Xet");
  const commit = (file: string, name: string) =>
    row(file).getByRole("link", { name, exact: true });
  await expect(commit("weights.bin", weightsCommit.title)).toHaveAttribute(
    "href",
    `${dataset}/commit/${weightsCommit.id}`,
  );
  const time = row("weights.bin").getByRole("cell").last().locator("time");
  await expect(time).toHaveAttribute("datetime", "2026-10-25T09:20:30.000Z");
  await expect(time).toHaveAttribute("title", /2026/);
  await expect(commit("data", folderCommit.title)).toHaveAttribute(
    "href",
    `${dataset}/commit/${folderCommit.id}`,
  );
  await expect(row("data").locator(".mi-file-size")).toHaveText("");
  await expect(row("README.md").getByRole("cell").first()).toHaveText("—");
  await expect(row("README.md").getByRole("cell").last()).toHaveText("—");
  for (const name of ["README.md", "legacy.bin", "data"]) {
    await expect(row(name)).toBeVisible();
    await expect(row(name).locator(badge)).toHaveCount(0);
  }
  await page.getByRole("button", { name: "加载更多" }).click();
  await expect(row("notes.md")).toBeVisible();
  await row("data").getByRole("button", { name: "data", exact: true }).click();
  await expect(row(nestedName).locator(badge)).toHaveText("Xet");
  await page.getByRole("button", { name: /点击切换到深色/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const fileBadge = row(nestedName).locator(badge);
  await expect(fileBadge).toHaveText("Xet");
  await expect(fileBadge.locator(":scope > *")).toHaveCount(0);
  await expect(row(nestedName).getByRole("cell").first()).toHaveCSS(
    "white-space",
    "nowrap",
  );
  await expect(fileBadge).toHaveCSS("color", "rgb(170, 183, 195)");
  await expect(
    row(nestedName).getByRole("link", { name: folderCommit.title }),
  ).toBeVisible();
  expect(
    await table.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  const revision = page.getByRole("combobox", { name: "版本" });
  await revision.click();
  await page.getByRole("option", {name: "plain", exact: true}).click();
  await expect(page).toHaveURL(/\/tree\/plain/);
  await expect(row("legacy.bin")).toBeVisible();
  await expect(page.locator(badge)).toHaveCount(0);
  await revision.click();
  await page.getByRole("option", {name: "native", exact: true}).click();
  await expect(filesTab.locator(badge)).toHaveText("Xet");
  await expect(row("weights.bin").locator(badge)).toHaveText("Xet");
  await row("data").getByRole("button", { name: "data", exact: true }).click();
  const resolve = `${dataset}/resolve/native/${encodedPath}`;
  const downloadLink = row(nestedName).getByRole("link", {
    name: `下载 ${nestedName}`,
  });
  await expect(downloadLink).toHaveAttribute("href", resolve);
  await page.route(`**${resolve}`, (route) =>
    route.fulfill({ body: "data", contentType: "application/octet-stream" }),
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    downloadLink.click(),
  ]);
  expect(download.suggestedFilename()).toBe(nestedName);
  await expect(page).toHaveURL(`${dataset}/tree/native/data`);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${model}/tree/main`);
  await expect(
    page.locator(".repo-tabs").getByRole("link", { name: /文件.*Xet/ }),
  ).toBeVisible();
  await expect(row("weights.bin").locator(badge)).toHaveText("Xet");
  await page.getByRole("button", { name: "加载更多" }).click();
  await expect(row("notes.md")).toBeVisible();
  await revision.click();
  await page.getByRole("option", {name: "native", exact: true}).click();
  await expect(page).toHaveURL(`${model}/tree/native`);
  await row("data").getByRole("button", { name: "data", exact: true }).click();
  await expect(
    row(nestedName).getByRole("link", { name: `下载 ${nestedName}` }),
  ).toHaveAttribute("href", `${model}/resolve/native/${encodedPath}`);
  await row(nestedName).getByRole("button", { name: nestedName }).click();
  await expect(page).toHaveURL(`${model}/blob/native/${encodedPath}`);

  enabled = false;
  await page.route(`**/api${model}`, (route) =>
    route.fulfill({ json: { ...repo, xetEnabled: true, hasXetFiles: false } }),
  );
  await page.goto(`${model}/tree/main`);
  await expect(row("legacy.bin")).toBeVisible();
  await expect(page.locator(badge)).toHaveCount(0);
  await page.goto(`${dataset}/tree/main`);
  await expect(row("weights.bin")).toBeVisible();
  await expect(page.locator(badge)).toHaveCount(0);
});
