import { expect, test } from "./fixtures";

test("one click plays audio in the table and switching rows stops the previous player", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const api = "/api/dataset-viewer/alice/demo";
  const file = { path: "data/full.parquet", format: "parquet", size: 400 };
  await page.route(`**${api}/files?*`, (route) =>
    route.fulfill({
      json: { files: [file], suggested_file: file, commit: "sample" },
    }),
  );
  await page.route(`**${api}/rows`, (route) => {
    expect(route.request().postDataJSON().audio).toBeUndefined();
    return route.fulfill({
      json: {
        columns: ["audio"],
        rows: [
          [{ type: "audio", path: "first.wav", deferred: true }],
          [{ type: "audio", path: "second.wav", deferred: true }],
        ],
        format: "parquet",
        total_rows: 2,
      },
    });
  });
  let preparations = 0;
  const source = (name: string) =>
    `${api}/audio?revision=sample&path=${name}.wav`;
  await page.route(`**${api}/audio/prepare`, (route) => {
    const row = preparations < 2 ? 1 : 0;
    expect(route.request().postDataJSON()).toMatchObject({
      revision: "sample",
      path: file.path,
      row,
      column: 0,
    });
    preparations += 1;
    return preparations === 1
      ? route.fulfill({
          status: 202,
          json: { status: "preparing", retry_after: 0.1 },
        })
      : route.fulfill({
          json: {
            status: "ready",
            src: source(row === 1 ? "second" : "first"),
          },
        });
  });
  let mediaRequests = 0;
  await page.route(`**${api}/audio?*`, (route) => {
    mediaRequests += 1;
    const pcmBytes = 8 * 16000;
    const wave = Buffer.alloc(44 + pcmBytes);
    wave.write("RIFF", 0);
    wave.writeUInt32LE(wave.length - 8, 4);
    wave.write("WAVEfmt ", 8);
    wave.writeUInt32LE(16, 16);
    wave.writeUInt16LE(1, 20);
    wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(8000, 24);
    wave.writeUInt32LE(16000, 28);
    wave.writeUInt16LE(2, 32);
    wave.writeUInt16LE(16, 34);
    wave.write("data", 36);
    wave.writeUInt32LE(pcmBytes, 40);
    const range = /^bytes=(\d+)-(\d*)$/.exec(
      route.request().headers().range ?? "",
    );
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Number(range[2]) : wave.length - 1;
    const body = wave.subarray(start, end + 1);
    return route.fulfill({
      body,
      status: range ? 206 : 200,
      contentType: "audio/wav",
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Length": String(body.length),
        ...(range && {
          "Content-Range": `bytes ${start}-${end}/${wave.length}`,
        }),
      },
    });
  });
  await page.goto("/datasets/alice/demo");
  const play = page.getByRole("button", { name: "播放音频，第 2 行，audio" });
  await expect(play).toBeVisible();
  expect(preparations).toBe(0);
  expect(mediaRequests).toBe(0);
  await play.click();
  const player = page.locator("td audio");
  await expect(player).toHaveAttribute("src", source("second"));
  await expect(player).toHaveJSProperty("controls", false);
  const controls = page.getByRole("group", {
    name: "音频播放器，第 2 行，audio",
  });
  await expect(controls).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(() =>
      player.evaluate((audio: HTMLAudioElement) => audio.played.length),
    )
    .toBeGreaterThan(0);
  await expect.poll(() => mediaRequests).toBeGreaterThan(0);
  expect(preparations).toBe(2);
  await controls.getByRole("button", { name: "暂停", exact: true }).click();
  await expect(player).toHaveJSProperty("paused", true);
  const seek = controls.getByRole("slider", { name: "播放进度" });
  await seek.press("Home");
  await expect(seek).toHaveValue("0");
  await seek.press("ArrowRight");
  await expect
    .poll(() => player.evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  await controls.getByRole("button", { name: "调节音量" }).click();
  await controls.getByRole("button", { name: "静音", exact: true }).click();
  await expect(player).toHaveJSProperty("muted", true);
  const volume = controls.getByRole("slider", { name: "音量", exact: true });
  await volume.press("Home");
  await expect(volume).toHaveValue("0");
  await volume.press("ArrowRight");
  await expect(player).toHaveJSProperty("volume", 0.01);
  await expect(player).toHaveJSProperty("muted", false);
  await volume.press("Escape");
  await expect(volume).toHaveCount(0);
  await controls.getByRole("button", { name: "继续播放" }).click();
  await expect(player).toHaveJSProperty("paused", false);
  await page.getByRole("button", { name: "播放音频，第 1 行，audio" }).click();
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute("src", source("first"));
  await expect(play).toBeVisible();
  await page.getByRole("button", { name: "查看第 2 行详情" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("dataset overview and full viewer select nested training data and render embedded images", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const request = "/api/dataset-viewer/alice/demo";
  const file = (path: string) => ({
    path,
    directory: false,
    format: "parquet",
    size: 400,
  });
  const trainFile = file("data/train.parquet");
  const testFile = file("test/shard-0.parquet");
  const firstSubsetShard = file("other/part-0.parquet");
  const secondSubsetShard = file("other/part-1.parquet");
  await page.route("**" + request + "/files?*", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (!query.has("auto_preview")) {
      expect(query.get("revision")).toBe("sample");
      await route.fulfill({
        json: {
          files: [{ path: "data", directory: true }],
          commit: "sample",
          folder: "",
          next_cursor: null,
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        files: [trainFile],
        folder: "data",
        commit: "sample",
        next_cursor: null,
        suggested_file: trainFile,
        preview_files: [
          trainFile,
          testFile,
          firstSubsetShard,
          secondSubsetShard,
        ],
        preview_subsets: [
          {
            name: "default",
            splits: [
              { name: "train", files: [trainFile.path] },
              { name: "test", files: [testFile.path] },
            ],
          },
          {
            name: "other",
            splits: [
              {
                name: "eval",
                files: [firstSubsetShard.path, secondSubsetShard.path],
              },
            ],
          },
        ],
      },
    });
  });
  const image =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2L8AAAAASUVORK5CYII=";
  await page.route("**" + request + "/rows", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.revision).toBe("sample");
    const train = body.path === "data/train.parquet";
    const other = body.path.startsWith("other/");
    const label = other
      ? body.path === firstSubsetShard.path
        ? 11
        : 13
      : train
        ? 5
        : 7;
    await route.fulfill({
      json: {
        columns: ["image", "label"],
        rows: [
          [image, label],
          [image, 0],
          [image, 4],
        ],
        column_count: 2,
        format: "parquet",
        total_rows: other ? 3 : train ? 60000 : 10000,
        has_more: !other,
      },
    });
  });
  await page.goto("/datasets/alice/demo");
  const location = page.getByRole("navigation", { name: "仓库位置" });
  await expect(location.getByRole("link", { name: "数据集" })).toHaveAttribute(
    "href",
    "/datasets",
  );
  await expect(location.locator('[aria-current="page"]')).toHaveText("demo");
  const viewer = page.getByRole("region", { name: "数据集查看器" });
  await expect(
    viewer.getByRole("img", { name: "第 1 行，image" }),
  ).toBeVisible();
  await expect(viewer.getByText(/共 60000 行/)).toBeVisible();
  const backgrounds = await viewer
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => getComputedStyle(row).backgroundColor),
    );
  expect(backgrounds[0]).not.toBe(backgrounds[1]);
  expect(backgrounds[1]).toBe("rgba(0, 0, 0, 0)");
  expect(backgrounds[0]).toBe(backgrounds[2]);
  const readme = page.getByRole("heading", { name: "Demo", exact: true });
  await expect(readme).toBeVisible();
  expect((await viewer.boundingBox())!.y).toBeLessThan(
    (await readme.boundingBox())!.y,
  );
  await viewer.getByRole("combobox", { name: "数据划分" }).selectOption("test");
  await expect(viewer.getByText(/共 10000 行/)).toBeVisible();
  await expect(
    viewer.getByRole("cell", { name: "7", exact: true }),
  ).toBeVisible();
  await viewer.getByRole("combobox", { name: "子集" }).selectOption("other");
  await expect(viewer.getByText("eval", { exact: true })).toBeVisible();
  await expect(
    viewer.getByRole("cell", { name: "11", exact: true }),
  ).toBeVisible();
  await expect(viewer.getByRole("combobox", { name: "数据文件" })).toHaveCount(
    0,
  );
  await viewer.getByRole("button", { name: "下一页" }).click();
  await expect(
    viewer.getByRole("cell", { name: "13", exact: true }),
  ).toBeVisible();
  await expect(
    viewer.getByRole("button", { name: "查看第 4 行详情" }),
  ).toBeVisible();
  await expect(viewer.getByText(/共 6 行/)).toBeVisible();
  await viewer.getByRole("button", { name: "上一页" }).click();
  await expect(
    viewer.getByRole("cell", { name: "11", exact: true }),
  ).toBeVisible();
  await viewer.getByRole("button", { name: "完整查看器" }).click();
  await expect(page).toHaveURL(/tab=viewer$/);
  await expect(
    viewer.getByRole("button", { name: /train.parquet/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(viewer.getByText(/共 60000 行/)).toBeVisible();
  const path = viewer.getByRole("navigation", { name: "数据文件路径" });
  await expect(path.locator('[aria-current="page"]')).toHaveText("data");
  await path.getByRole("button", { name: "仓库文件" }).click();
  await expect(viewer.getByRole("button", { name: "data 目录" })).toBeVisible();
});
