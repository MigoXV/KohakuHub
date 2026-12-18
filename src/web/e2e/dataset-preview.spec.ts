import { expect, test } from "./fixtures";

test("audio preview scrolls, resizes columns, and paginates fifty rows", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const api = "/api/dataset-viewer/alice/demo";
  let rowCount = 151;
  const file = { path: "data/full.parquet", format: "parquet", size: 400 };
  await page.route(`**${api}/files?*`, (route) =>
    route.fulfill({
      json: { files: [file], suggested_file: file, commit: "sample" },
    }),
  );
  let pendingRows: Promise<void> | undefined;
  let failNextPage = false;
  function holdNextPage() {
    let release!: () => void;
    pendingRows = new Promise((resolve) => {
      release = resolve;
    });
    return release;
  }
  await page.route(`**${api}/rows`, async (route) => {
    const { offset, limit, audio } = route.request().postDataJSON();
    expect(audio).toBeUndefined();
    expect(limit).toBe(50);
    const held = pendingRows;
    pendingRows = undefined;
    await held;
    if (failNextPage) {
      failNextPage = false;
      return route.fulfill({ status: 500, json: { error: "读取失败" } });
    }
    return route.fulfill({
      json: {
        columns: ["audio", "text", "tts_voice_file"],
        rows: Array.from(
          { length: Math.min(limit, rowCount - offset) },
          (_, i) => [
            { type: "audio", path: `${offset + i}.wav`, deferred: true },
            "这是用来核对相邻列位置的样本文本。",
            `audio/${1383 + offset + i}.wav`,
          ],
        ),
        format: "parquet",
        total_rows: rowCount,
        has_more: offset + limit < rowCount,
      },
    });
  });
  let preparations = 0;
  let retried = false;
  let releasePreparation!: () => void;
  const firstPreparation = new Promise<void>((resolve) => {
    releasePreparation = resolve;
  });
  const source = (name: string) =>
    `${api}/audio?revision=sample&path=${name}.wav`;
  await page.route(`**${api}/audio/prepare`, async (route) => {
    const { row } = route.request().postDataJSON();
    expect(route.request().postDataJSON()).toMatchObject({
      revision: "sample",
      path: file.path,
      row,
      column: 0,
      delivery: "progressive",
    });
    preparations += 1;
    if (preparations === 1) {
      expect(row).toBe(1);
      await firstPreparation;
    }
    if (row === 2 && !retried) {
      retried = true;
      return route.fulfill({
        status: 500,
        json: {
          error: "很长的准备失败说明，应该保持行宽和行高不变。".repeat(3),
        },
      });
    }
    return preparations === 1
      ? route.fulfill({
          status: 202,
          json: { status: "preparing", retry_after: 0.1 },
        })
      : route.fulfill({
          json: {
            status: "ready",
            src: source(row === 1 ? "second" : row === 0 ? "first-opus" : "first"),
            fallback_src: row === 0 ? source("first") : undefined,
          },
        });
  });
  let mediaRequests = 0;
  let failedOpusRequests = 0;
  let releaseMetadata!: () => void;
  const firstMedia = new Promise<void>((resolve) => {
    releaseMetadata = resolve;
  });
  await page.route(`**${api}/audio?*`, async (route) => {
    mediaRequests += 1;
    if (new URL(route.request().url()).searchParams.get("path") === "first-opus.wav") {
      failedOpusRequests += 1;
      return route.fulfill({ status: 415 });
    }
    if (mediaRequests === 1) await firstMedia;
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
  await expect(
    page.locator(".dataset-overview-sidebar .repo-facts").first(),
  ).toContainText("音频、文本");
  const player = page.locator("td audio");
  const controls = page.getByRole("group", {
    name: "音频播放器，第 2 行，audio",
  });
  const seek = controls.getByRole("slider", { name: "播放进度" });
  const volumeControl = controls.getByRole("button", { name: "调节音量" });
  const duration = controls.locator(".dataset-audio-duration");
  const controlGeometry = () =>
    controls.locator(".dataset-audio-controls > *").evaluateAll((elements) =>
      elements.map((element) => {
        const { left, width, height } = element.getBoundingClientRect();
        return [left, width, height];
      }),
    );
  const geometry = () =>
    page
      .getByRole("table")
      .first()
      .evaluate((table: HTMLTableElement) => {
        const [audio, neighbor] = Array.from(table.tHead!.rows[0].cells).slice(
          1,
        );
        const rows = Array.from(table.tBodies[0].rows);
        const slot = rows[1]
          .querySelector(".dataset-cell-audio")!
          .getBoundingClientRect();
        return [
          table.offsetWidth,
          audio.offsetWidth,
          neighbor.offsetLeft,
          slot.width,
          slot.height,
          ...rows.map((row) => row.offsetHeight),
        ];
      });
  await expect(play).toBeVisible();
  const rows = page.locator(".dataset-table-scroll tbody tr");
  await expect(
    page.getByRole("columnheader", { name: "tts_voice_file" }),
  ).toContainText("string");
  const reference = rows
    .nth(2)
    .getByRole("cell", { name: "audio/1385.wav", exact: true });
  await expect(reference).toHaveText("audio/1385.wav");
  await expect(reference.getByRole("button")).toHaveCount(0);
  const audioBackground = (index: number) =>
    rows
      .nth(index)
      .locator(".dataset-audio-inline")
      .evaluate((element) => getComputedStyle(element).backgroundColor);
  const expectColumnRules = async () => {
    const [headers, cells] = await rows
      .first()
      .evaluate((row: HTMLTableRowElement) => {
        const table = row.closest("table")!;
        return [table.tHead!.rows[0], row].map(({ cells }) =>
          Array.from(cells, (cell) => {
            const { boxShadow, borderBottomColor } = getComputedStyle(cell);
            return {
              boxShadow,
              borderBottomColor,
              right: cell.getBoundingClientRect().right,
            };
          }),
        );
      });
    for (const [index, { boxShadow, borderBottomColor, right }] of cells
      .slice(0, -1)
      .entries()) {
      expect(borderBottomColor).toBeTruthy();
      expect(boxShadow).toBe("none");
      expect(headers[index].boxShadow).toBe(boxShadow);
      expect(headers[index].right).toBeCloseTo(right, 1);
    }
    expect(cells.at(-1)?.boxShadow).toBe("none");
    expect(headers.at(-1)?.boxShadow).toBe("none");
  };
  for (const theme of ["苍渊深色", "白垣浅色"]) {
    const odd = await audioBackground(0);
    const even = await audioBackground(1);
    expect(odd).toBe(even);
    expect(await audioBackground(2)).toBe(odd);
    await rows.nth(1).hover();
    const hovered = await audioBackground(1);
    expect(hovered).not.toBe(even);
    await rows.first().hover();
    expect(await audioBackground(0)).toBe(hovered);
    await expectColumnRules();
    await page.getByRole("button", { name: `点击切换到${theme.slice(-2)}` }).click();
  }
  const baseline = await geometry();
  expect(baseline.slice(3, 5)).toEqual([248, 44]);
  await expect(play).toHaveCSS("width", "36px");
  await expect(play).toHaveCSS("height", "36px");
  const expectStable = async () => {
    for (const [index, measured] of (await geometry()).entries()) {
      expect(Math.abs(measured - baseline[index])).toBeLessThanOrEqual(1);
    }
  };
  expect(preparations).toBe(0);
  expect(mediaRequests).toBe(0);
  await expect(player).toHaveCount(0);
  await expect(seek).toBeVisible();
  await expect(seek).toBeDisabled();
  await expect(volumeControl).toBeVisible();
  await expect(duration).toHaveText("–:–");
  const initialControls = await controlGeometry();
  await play.click();
  await expect(controls.getByRole("status")).toHaveText("正在准备音频…");
  await expect(play).toBeDisabled();
  await expect(seek).toBeDisabled();
  await expect(duration).toHaveText("–:–");
  expect(await controlGeometry()).toEqual(initialControls);
  await expectStable();
  releasePreparation();
  await expect(player).toHaveAttribute("src", source("second"));
  await expect.poll(() => mediaRequests).toBeGreaterThan(0);
  await expect(seek).toBeDisabled();
  await expect(duration).toHaveText("–:–");
  expect(await controlGeometry()).toEqual(initialControls);
  releaseMetadata();
  await expect(duration).toHaveText("0:08");
  await expect(seek).toBeEnabled();
  expect(await controlGeometry()).toEqual(initialControls);
  await expect(player).toHaveJSProperty("controls", false);
  await expect(controls).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(() =>
      player.evaluate((audio: HTMLAudioElement) => audio.played.length),
    )
    .toBeGreaterThan(0);
  await expect.poll(() => mediaRequests).toBeGreaterThan(0);
  expect(preparations).toBe(2);
  await expectStable();
  await controls.getByRole("button", { name: "暂停", exact: true }).click();
  await expect(player).toHaveJSProperty("paused", true);
  await seek.press("Home");
  await expect(seek).toHaveValue("0");
  await seek.press("ArrowRight");
  await expect
    .poll(() => player.evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  await controls.getByRole("button", { name: "调节音量" }).click();
  await expectStable();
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
  expect(failedOpusRequests).toBe(1);
  await expectStable();
  await expect(play).toBeVisible();
  await expect(duration).toHaveText("–:–");
  await page.getByRole("button", { name: "播放音频，第 3 行，audio" }).click();
  await expect(page.getByText(/很长的准备失败说明/)).toBeVisible();
  await expectStable();
  await page.getByRole("button", { name: "重试音频" }).click();
  await expect(player).toHaveCount(1);
  await expectStable();
  await page.getByRole("button", { name: "查看第 2 行详情" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".mi-dialog-split")).toHaveAttribute("data-ratio", "3:2");
  await expect(dialog.getByLabel("字段详情")).toBeVisible();
  await expect(
    dialog.getByText("audio/1384.wav", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "播放音频", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const pager = page.getByLabel("数据分页");
  const table = page.getByLabel("数据预览", { exact: true });
  const previous = pager.getByRole("button", { name: "上一页" });
  const next = pager.getByRole("button", { name: "下一页" });
  const tableHeight = () => table.evaluate((el) => el.offsetHeight);
  const expectPageHeld = async (range: string, height: number) => {
    await expect(table).toHaveAttribute("aria-busy", "true");
    await expect(pager).toContainText(range);
    await expect(next).toBeDisabled();
    await expect(previous).toBeDisabled();
    expect(await tableHeight()).toBe(height);
  };
  await expect(pager).toContainText("1–50 行");
  const handle = table.getByRole("separator", { name: "调整 text 列宽" });
  const audioHeader = table.getByRole("columnheader", {
    name: "audio",
    exact: true,
  });
  const textHeader = table.getByRole("columnheader", {
    name: "text",
    exact: true,
  });
  const textWidth = (await textHeader.boundingBox())!.width;
  const audioWidth = (await audioHeader.boundingBox())!.width;
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    grip.x + grip.width / 2 + 105,
    grip.y + grip.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  expect((await textHeader.boundingBox())!.width).toBeCloseTo(
    textWidth + 105,
    0,
  );
  expect((await audioHeader.boundingBox())!.width).toBeCloseTo(audioWidth, 0);
  await expectColumnRules();
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  expect((await textHeader.boundingBox())!.width).toBeCloseTo(
    textWidth + 89,
    0,
  );

  await table.hover();
  await page.mouse.wheel(0, 6000);
  await expect(
    table.getByRole("button", { name: "查看第 50 行详情" }),
  ).toBeInViewport();
  const scrolled = await table.evaluate((region) => region.scrollTop);
  expect(scrolled).toBeGreaterThan(0);
  expect(
    await textHeader.evaluate((header) => header.getBoundingClientRect().top),
  ).toBeCloseTo(
    await table.evaluate((region) => region.getBoundingClientRect().top),
    0,
  );
  const firstHeight = await tableHeight();
  const releaseNext = holdNextPage();
  failNextPage = true;
  await next.click();
  await expectPageHeld("1–50 行", firstHeight);
  expect(await table.evaluate((region) => region.scrollTop)).toBe(scrolled);
  releaseNext();
  await expect(pager.getByRole("alert")).toHaveText("翻页失败");
  expect(await tableHeight()).toBe(firstHeight);
  await expect(pager).toContainText("1–50 行");
  const releaseRetry = holdNextPage();
  await pager.getByRole("button", { name: "重试" }).click();
  await expectPageHeld("1–50 行", firstHeight);
  releaseRetry();
  await expect(pager).toContainText("51–100 行");
  await expect(table).toBeFocused();
  expect(await table.evaluate((region) => region.scrollTop)).toBe(0);
  expect((await textHeader.boundingBox())!.width).toBeCloseTo(
    textWidth + 89,
    0,
  );
  await expect(table.getByRole("row").nth(1)).toBeInViewport();
  for (const [first, last] of [
    [101, 150],
    [151, 151],
  ]) {
    await next.click();
    await expect(pager).toContainText(`${first}–${last} 行`);
    await expect(table).toBeFocused();
    await expect(table.getByRole("row").nth(1)).toBeInViewport();
  }
  await expect(next).toBeDisabled();
  const lastHeight = await tableHeight();
  const releasePrevious = holdNextPage();
  await previous.click();
  await expectPageHeld("151–151 行", lastHeight);
  releasePrevious();
  await expect(pager).toContainText("101–150 行");
  await expect(player).toHaveCount(0);
  expect(preparations).toBe(5);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => table.evaluate((region) => region.scrollWidth - region.clientWidth)).toBeLessThanOrEqual(1);
  await expect(rows.first().getByRole("button", {name:/播放音频/})).toBeVisible();
  rowCount = 31;
  await page.goto("/datasets/alice/demo");
  await expect(pager).toContainText("1–31 行");
  await expect(previous).toHaveCount(0);
  await expect(next).toHaveCount(0);
  await page.getByRole("button", { name: "进入数据工作台" }).click();
  await expect(pager).toContainText("1–31 行");
  await expect(previous).toHaveCount(0);
  await expect(next).toHaveCount(0);
});

test("dataset overview and full viewer select nested training data and render embedded images", async ({
  page,
  authenticate,
  errors,
}) => {
  authenticate();
  void errors;
  await page.setViewportSize({ width: 1440, height: 768 });
  const request = "/api/dataset-viewer/alice/demo";
  await page.route("**/api/datasets/alice/demo/readme?*", (route) =>
    route.fulfill({
      contentType: "text/plain",
      body:
        "# Demo\n\n正文和 [文档](/docs)。\n\n| 字段 | 说明 |\n| --- | --- |\n| label | 标签 |" +
        Array.from(
          { length: 20 },
          (_, index) => `\n\n说明段落 ${index + 1}。`,
        ).join(""),
    }),
  );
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
  let releaseFiles!: () => void;
  let releaseRows!: () => void;
  let shortRowsReady: Promise<void> | undefined;
  const filesReady = new Promise<void>((resolve) => {
    releaseFiles = resolve;
  });
  const rowsReady = new Promise<void>((resolve) => {
    releaseRows = resolve;
  });
  await page.route("**" + request + "/files?*", async (route) => {
    await filesReady;
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("auto_preview")).toBe("true");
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
    await rowsReady;
    const body = route.request().postDataJSON();
    expect(body.revision).toBe("sample");
    expect(body.limit).toBe(50);
    const train = body.path === "data/train.parquet";
    const other = body.path.startsWith("other/");
    if (other) await shortRowsReady;
    const label = other
      ? body.path === firstSubsetShard.path
        ? 11
        : 13
      : train
        ? 5
        : 7;
    const columns = other
      ? ["image", "label", "audio", "text"]
      : ["image", "label"];
    await route.fulfill({
      json: {
        columns,
        rows: (other
          ? [label, 0, 4]
          : Array.from({ length: body.limit }, (_, i) => (i === 0 ? label : 0))
        ).map((value) =>
          other
            ? [
                image,
                value,
                { type: "audio", path: "sample.wav", deferred: true },
                "A long sample caption verifies the layout for multiple fields and preserves room for audio. ".repeat(
                  8,
                ),
              ]
            : [image, value],
        ),
        column_count: columns.length,
        format: "parquet",
        total_rows: other ? 3 : train ? 60000 : 10000,
        has_more: !other,
      },
    });
  });
  await page.goto("/datasets/alice/demo");
  const heading = page.getByRole("heading", { level: 1, name: "alice / demo" });
  await expect(heading.getByRole("link", { name: "alice" })).toHaveAttribute(
    "href",
    "/alice",
  );
  await expect(page.getByRole("navigation", { name: "仓库位置" })).toHaveCount(0);
  const viewer = page.getByRole("region", { name: "数据集查看器" });
  const viewport = viewer.getByLabel("数据预览", { exact: true });
  const height = () => viewport.evaluate((element) => element.offsetHeight);
  const footerTop = () =>
    viewer
      .locator(".dataset-pager")
      .evaluate((element) => element.getBoundingClientRect().top);
  await expect(viewport.getByRole("status")).toHaveText("正在查找数据文件…");
  expect(await height()).toBeCloseTo(312, 0);
  await page.setViewportSize({ width: 390, height: 700 });
  expect(await height()).toBe(312);
  await page.setViewportSize({ width: 1440, height: 768 });
  const reservedFooterTop = await footerTop();
  releaseFiles();
  await expect(viewport.getByRole("status")).toHaveText("正在读取数据…");
  expect(await height()).toBeCloseTo(312, 0);
  expect(await footerTop()).toBeCloseTo(reservedFooterTop, 0);
  releaseRows();
  const main = page.getByRole("main", { name: "数据集详情内容" });
  const overview = page.getByRole("region", { name: "数据集概览内容" });
  const aside = page.locator(".dataset-overview-sidebar");
  await expect(main).toHaveCSS("overflow-y", "auto");
  await expect(overview).toHaveCSS("overflow-y", "visible");
  await expect(aside).toHaveCSS("overflow-y", "visible");
  expect((await main.boundingBox())!.width).toBe(1440);
  await expect(viewer.getByLabel("数据预览")).not.toHaveCSS(
    "scrollbar-width",
    "none",
  );
  const [pageScrollbar, overviewScrollbar, previewScrollbar] =
    await page.evaluate(() =>
      [
        document.documentElement,
        document.querySelector(".hub-main--dataset-reading")!,
        document.querySelector(".dataset-table-scroll")!,
      ].map((element) => {
        const bar = getComputedStyle(element, "::-webkit-scrollbar");
        const thumb = getComputedStyle(element, "::-webkit-scrollbar-thumb");
        return [
          bar.width,
          thumb.backgroundColor,
          thumb.borderLeftWidth,
          thumb.borderRadius,
          getComputedStyle(element, "::-webkit-scrollbar-track").backgroundColor,
        ];
      }),
    );
  for (const [width, color, border, radius, track] of [pageScrollbar, overviewScrollbar, previewScrollbar]) {
    expect([width, border, radius, track]).toEqual(["6px", "0px", "6px", "rgba(0, 0, 0, 0)"]);
    // Chromium can report the hover color for the document scrollbar.
    expect(["rgb(199, 205, 200)", "rgb(99, 119, 116)"]).toContain(color);
  }
  await expect(viewer.getByLabel("数据分页")).toContainText("1–50 行");
  expect(await height()).toBeCloseTo(312, 0);
  expect(await footerTop()).toBeCloseTo(reservedFooterTop, 0);
  const position = () => main.evaluate((region) => region.scrollTop);
  const asidePosition = () =>
    aside.evaluate((element) => element.getBoundingClientRect().top);
  const initialAsideTop = await asidePosition();
  await aside.getByRole("heading", { name: "仓库信息" }).hover();
  await page.mouse.wheel(0, 90);
  await expect.poll(position).toBeGreaterThan(0);
  expect(initialAsideTop - (await asidePosition())).toBeCloseTo(
    await position(),
    0,
  );
  await main.evaluate((element) => {
    element.scrollTop = 0;
  });
  await viewer.getByRole("button", { name: "样本预览" }).hover();
  await page.mouse.wheel(0, 120);
  await expect.poll(position).toBeGreaterThan(0);
  expect(initialAsideTop - (await asidePosition())).toBeCloseTo(
    await position(),
    0,
  );
  await main.focus();
  await page.keyboard.press("End");
  await expect
    .poll(() =>
      main.evaluate(
        (region) =>
          region.scrollHeight - region.clientHeight - region.scrollTop,
      ),
    )
    .toBeLessThanOrEqual(1);
  const savedPosition = await position();
  await page.getByRole("link", { name: "数据工作台", exact: true }).click();
  await expect(page).toHaveURL(/tab=viewer$/);
  const overviewTab = page.getByRole("link", { name: "概览", exact: true });
  await overviewTab.press("Enter");
  await expect(overviewTab).toBeFocused();
  await expect(overviewTab).toHaveCSS("outline-style", "solid");
  await expect(overviewTab).toHaveCSS("outline-width", "2px");
  await expect(overviewTab).toHaveCSS("outline-offset", "2px");
  await expect.poll(position).toBe(savedPosition);
  await main.focus();
  await page.keyboard.press("Home");
  await expect.poll(position).toBe(0);
  const table = viewer.getByRole("table");
  const labelOffset = () =>
    table.evaluate((node) => {
      const [number, , label] = node.querySelectorAll("thead th");
      return (
        (label.getBoundingClientRect().left -
          number.getBoundingClientRect().right) /
        (node.getBoundingClientRect().right -
          number.getBoundingClientRect().right)
      );
    });
  await expect(
    viewer.getByRole("img", { name: "第 1 行，image" }),
  ).toBeVisible();
  const header = viewer.getByRole("columnheader", {
    name: "image",
    exact: true,
  });
  await expect(header).toContainText("image · PNG");
  await expect(header).toHaveCSS("height", "40px");
  await expect(header).toHaveCSS("border-bottom-width", "1px");
  await expect(viewer.getByRole("img", { name: "第 1 行，image" })).toHaveCSS(
    "width",
    "50px",
  );
  await expect(viewer.locator("tbody tr:first-child td").first()).toHaveCSS(
    "border-bottom-width",
    "1px",
  );
  await expect(viewer.getByText("共 60,000 行", { exact: true })).toBeVisible();
  await expect(aside.locator(".repo-facts").first()).toContainText("60,000");
  await expect(table).toHaveCSS("table-layout", "fixed");
  expect(await labelOffset()).toBeCloseTo(0.55, 2);
  const backgrounds = await viewer
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => getComputedStyle(row).backgroundColor),
    );
  const [stripe, base] = backgrounds;
  expect(base).toBe("rgba(0, 0, 0, 0)");
  expect(stripe).toBe(base);
  expect(backgrounds).toEqual(
    Array.from({ length: 50 }, (_, index) => (index % 2 === 0 ? stripe : base)),
  );
  await expect(header).toHaveCSS("background-color", "rgb(248, 247, 242)");
  const readme = page.getByRole("heading", { name: "Demo", exact: true });
  await expect(readme).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = (command) => {
      if (
        command !== "copy" ||
        !(document.activeElement instanceof HTMLTextAreaElement)
      )
        return false;
      document.body.dataset.copiedCommands = document.activeElement.value;
      return true;
    };
  });
  await page.getByRole("button", { name: "克隆与下载", exact: true }).click();
  const usage = page.getByRole("dialog", { name: "克隆与下载" });
  const origin = new URL(page.url()).origin;
  const commands = `export HF_ENDPOINT=${origin}\nhf download alice/demo --repo-type dataset --revision main`;
  await expect(usage.locator("pre code").last()).toHaveJSProperty(
    "textContent",
    commands,
  );
  await expect(
    usage.getByText(`git clone ${origin}/alice/demo.git`, { exact: true }),
  ).toBeVisible();
  await usage.getByRole("button", { name: "复制使用 Hugging Face CLI 下载命令" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied-commands",
    commands,
  );
  await page.keyboard.press("Escape");
  await expect(usage).toHaveCount(0);
  for (const width of [768, 900, 1024, 1440, 1600, 1920]) {
    await page.setViewportSize({width, height:768});
    const reading = (await overview.boundingBox())!;
    const sidebar = (await aside.boundingBox())!;
    if (width >= 900) {
      expect(sidebar.width).toBe(296);
      expect(sidebar.x - reading.x - reading.width).toBeCloseTo(Math.min(48, width * 0.0375),0);
      expect(sidebar.y).toBeCloseTo(reading.y,0);
    } else {
      expect(sidebar.y).toBeGreaterThan(reading.y);
    }
    if(width >= 1440) expect(reading.width).toBe(904);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 768 });
  const [mobileReading, mobileSidebar] = await Promise.all([
    overview.boundingBox(),
    aside.locator(".dataset-summary-group").boundingBox(),
  ]);
  expect(mobileReading!.x).toBe(20);
  expect(mobileSidebar!.x).toBe(mobileReading!.x);
  expect(mobileSidebar!.y).toBeGreaterThan(mobileReading!.y + mobileReading!.height);
  const mobileRepositoryDetails = await aside
    .locator(".repo-details")
    .boundingBox();
  expect(mobileRepositoryDetails!.y).toBeGreaterThanOrEqual(
    mobileReading!.y + mobileReading!.height,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 768 });
  const settings = page.getByRole("link", { name: "设置", exact: true });
  await expect(settings).toBeVisible();
  expect((await settings.boundingBox())!.x).toBeGreaterThan(
    (await aside.boundingBox())!.x,
  );
  const body = page.locator(".markdown-body");
  const checkReadme = async (color: string, accent: string) => {
    await expect(readme).toHaveCSS("color", color);
    await expect(body.locator("p").first()).toHaveCSS("color", color);
    await expect(body.getByRole("columnheader", { name: "字段" })).toHaveCSS(
      "color",
      color,
    );
    await expect(body.getByRole("cell", { name: "标签" })).toHaveCSS(
      "color",
      color,
    );
    await expect(body.getByRole("link", { name: "文档" })).toHaveCSS(
      "color",
      accent,
    );
  };
  await checkReadme("rgb(37, 42, 42)", "rgb(93, 112, 108)");
  await page.getByRole("button", { name: /点击切换到深色/ }).click();
  await expect(viewer.locator("tbody tr").first()).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await checkReadme("rgb(231, 238, 244)", "rgb(180, 210, 233)");
  expect((await viewer.boundingBox())!.y).toBeLessThan(
    (await readme.boundingBox())!.y,
  );
  const split = viewer.getByRole("combobox", { name: "数据划分" });
  const toolbar = viewer.locator(".dataset-standard-toolbar");
  const splitArea = split.locator("..");
  await expect(splitArea).toBeVisible();
  await expect(split).toHaveCSS("font-family", /Noto Sans/);
  await expect(split).toHaveCSS("font-size", "14px");
  await expect(header).toHaveCSS("background-color", "rgb(8, 10, 13)");
  expect((await splitArea.boundingBox())!.width).toBeLessThan((await toolbar.boundingBox())!.width / 2);
  await split.press("Space");
  const options = page.getByRole("listbox", { name: "数据划分" });
  await expect(options).toBeVisible();
  await expect(options).toHaveCSS("backdrop-filter", "blur(24px)");
  await expect(options).toHaveCSS("border-top-width", "0px");
  const testSplit=options.getByRole("option",{name:/test$/});
  await expect(testSplit).toHaveCSS("color","rgb(231, 238, 244)");
  await expect(testSplit).toHaveCSS("font-size","14px");
  await expect(testSplit).toHaveCSS("line-height","20px");
  await page.keyboard.press("Escape");
  await expect(split).toBeFocused();
  await split.click();
  await page.getByRole("option", {name: /test$/}).click();
  await expect(viewer.getByText("共 10,000 行", { exact: true })).toBeVisible();
  await expect(aside.locator(".repo-facts").first()).toHaveText(
    /default \/ test.*10,000/,
  );
  await expect(
    viewer.getByRole("cell", { name: "7", exact: true }),
  ).toBeVisible();
  expect(await labelOffset()).toBeCloseTo(0.55, 2);
  let releaseShortRows!: () => void;
  shortRowsReady = new Promise<void>((resolve) => {
    releaseShortRows = resolve;
  });
  await viewer.getByRole("combobox", { name: "子集" }).click();
  await page.getByRole("option", {name: "other", exact: true}).click();
  await expect(viewport.getByRole("status")).toHaveText("正在读取数据…");
  expect(await height()).toBeCloseTo(312, 0);
  releaseShortRows();
  await expect(viewer.getByText("other / eval", { exact: true })).toBeVisible();
  await expect(viewer.getByText("other / eval", { exact: true })).toHaveCSS(
    "font-weight",
    "400",
  );
  await expect(
    viewer.getByRole("cell", { name: "11", exact: true }),
  ).toBeVisible();
  await expect(table).toHaveCSS("table-layout", "auto");
  await expect(
    viewer.getByRole("button", { name: "播放音频，第 1 行，audio" }),
  ).toBeVisible();
  await expect(viewer.getByText(/A long sample caption/).first()).toBeVisible();
  await expect(table.locator("tbody > tr[aria-expanded]")).toHaveCount(0);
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
  expect(await height()).toBeLessThan(461);
  await viewer.getByRole("cell", { name: "13", exact: true }).click();
  await expect(page).toHaveURL(/tab=viewer$/);
  await expect(viewer.getByLabel("数据分页")).toContainText("4–6 行");
  const target = table.locator("tbody > tr").first();
  await expect(target).toHaveAttribute("aria-expanded", "true");
  await expect(target).toBeFocused();
  await expect(
    target.getByRole("cell", { name: "13", exact: true }),
  ).toBeVisible();
  await viewer.getByRole("button", { name: "上一页" }).click();
  await expect(viewer.getByLabel("数据分页")).toContainText("1–3 行");
  await page.getByRole("link", { name: "概览", exact: true }).click();
  await expect(viewer.getByLabel("数据分页")).toContainText("4–6 行");
  const sixthRow = table.locator("tbody > tr").nth(2);
  await sixthRow.press("Space");
  await expect(page).toHaveURL(/tab=viewer$/);
  await expect(sixthRow).toHaveAttribute("aria-expanded", "true");
  await expect(sixthRow).toBeFocused();
  await viewer.getByRole("combobox", { name: "子集" }).click();
  await page.getByRole("option", {name: "default", exact: true}).click();
  await expect(viewer.getByText("共 60,000 行", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "概览", exact: true }).click();
  await expect(viewer.getByLabel("数据分页")).toContainText("4–6 行");
  await viewer.getByRole("button", { name: "上一页" }).click();
  await expect(viewer.getByText("共 6 行", { exact: true })).toBeVisible();
  await expect(
    viewer.getByRole("cell", { name: "11", exact: true }),
  ).toBeVisible();
  await viewer.getByRole("button", { name: "进入数据工作台" }).click();
  await expect(page).toHaveURL(/tab=viewer$/);
  await expect(viewer.getByText("共 60,000 行", { exact: true })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(header).toHaveCSS("background-color", "rgb(8, 10, 13)");
  await expect(viewer.locator("tbody tr").first()).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(
    viewer.getByRole("navigation", { name: "数据文件路径" }),
  ).toHaveCount(0);
  await expect(viewer.getByRole("searchbox")).toHaveCount(0);
  await expect(viewer.getByLabel("数据预览")).toHaveCount(1);
  await expect(viewer.getByLabel("数据预览")).not.toHaveCSS(
    "scrollbar-width",
    "none",
  );
  expect(await labelOffset()).toBeCloseTo(0.55, 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(table).toHaveCSS("table-layout", "auto");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await viewer.getByRole("combobox", { name: "子集" }).click();
  await page.getByRole("option", {name: "other", exact: true}).click();
  const viewerRows = table.locator("tbody > tr");
  const firstRow = viewerRows.nth(0);
  const secondRow = viewerRows.nth(1);
  const caption = firstRow.getByRole("cell").last();
  await expect(caption).toContainText("A long sample caption");
  const collapsedHeight = await firstRow.evaluate((row) => row.offsetHeight);
  const columnWidth = (await caption.boundingBox())!.width;
  await caption.click();
  await page.mouse.move(0, 0);
  await expect(firstRow).toHaveAttribute("aria-expanded", "true");
  await expect(firstRow).toHaveCSS("background-color", "rgb(29, 43, 55)");
  expect(await firstRow.evaluate((row) => row.offsetHeight)).toBeGreaterThan(
    collapsedHeight,
  );
  expect((await caption.boundingBox())!.width).toBe(columnWidth);
  await expect(caption.locator(".dataset-cell-text")).toHaveCSS(
    "-webkit-line-clamp",
    "none",
  );
  await caption.click();
  await expect(firstRow).toHaveAttribute("aria-expanded", "false");
  expect(await firstRow.evaluate((row) => row.offsetHeight)).toBe(
    collapsedHeight,
  );
  await firstRow.press("Enter");
  await secondRow.press("Space");
  await expect(firstRow).toHaveAttribute("aria-expanded", "false");
  await expect(secondRow).toHaveAttribute("aria-expanded", "true");
  await secondRow.getByRole("button", { name: "查看第 2 行详情" }).click();
  const rowDialog = page.getByRole("dialog", { name: "第 2 行" });
  await expect(rowDialog).toBeVisible();
  await expect(rowDialog).toHaveCSS("width", "390px");
  await expect(rowDialog.getByRole("button", {name: "查看图片"})).toBeVisible();
  await rowDialog.getByRole("button", {name: "查看图片"}).click();
  await expect(rowDialog.locator("img")).toBeVisible();
  await expect(viewer).toHaveCount(0);
  await rowDialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(secondRow).toHaveAttribute("aria-expanded", "true");
  await viewer.getByRole("button", { name: "下一页" }).click();
  await expect(
    viewer.getByRole("button", { name: "查看第 4 行详情" }),
  ).toBeVisible();
  await expect(table.locator('tr[aria-expanded="true"]')).toHaveCount(0);
  await expect(firstRow).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(secondRow).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.getByRole("link", { name: "概览", exact: true }).click();
  await expect(viewer.getByRole("combobox", { name: "子集" })).toHaveText("other");
});

test("metadata, workbench and file history keep version-specific state", async ({
  page,
  authenticate,
  errors,
}) => {
  void authenticate;
  void errors;
  const root = "/datasets/alice/demo";
  const viewerApi = `/api/dataset-viewer/alice/demo`;
  const sheet = (format: string, path: string) => ({ format, path, size: 512 });
  const csv = sheet("csv", "data/records.csv");
  const tar = sheet("tar", "data/archive.tar");

  await page.route(`**${viewerApi}/statistics`, (route) =>
    route.fulfill({
      json: {
        row_count: 10,
        partial: true,
        columns: {
          title: {
            kind: "lengths",
            missing: 1,
            bins: [2, 7],
            edges: [0, 1, 2],
            min: 0,
            max: 2,
          },
          label: {
            kind: "classes",
            type: "int",
            missing: 0,
            unique: 2,
            frequencies: [
              ["A", 7],
              ["B", 3],
            ],
          },
        },
      },
    }),
  );
  let readmeUnavailable = true;
  await page.route(`**/api${root}/readme?*`, (route) => {
    expect(new URL(route.request().url()).searchParams.get("filename")).toBe(
      "README.md",
    );
    if (readmeUnavailable) {
      readmeUnavailable = false;
      return route.fulfill({ status: 503 });
    }
    return route.fulfill({
      body: "---\nlicense: mit\ndataset_info:\n  features:\n    - name: title\n      dtype: string\n---\n# 实际文档\n",
      contentType: "text/plain",
    });
  });
  await page.route(`**/api${root}/refs`, (route) =>
    route.fulfill({
      json: { branches: [{ name: "main" }], tags: [{ name: "v1" }] },
    }),
  );
  await page.route(`**/api${root}/tree/**`, (route) => {
    const url = new URL(route.request().url());
    const folder = url.pathname.endsWith("/data");
    const cursor = url.searchParams.get("cursor");
    return route.fulfill({
      json: folder
        ? cursor
          ? [{ path: "data/extra.csv", type: "file", size: 12 }]
          : [
              { ...csv, type: "file" },
              { ...tar, type: "file" },
            ]
        : [
            { path: "README.md", type: "file", size: 64 },
            { path: "data", type: "directory" },
          ],
      headers:
        folder && !cursor
          ? { Link: `<${url.pathname}?cursor=second>; rel="next"` }
          : {},
    });
  });
  await page.route(`**/api${root}/commits/*?*`, (route) =>
    route.fulfill({
      json: [
        {
          id: "123456789",
          title: "Add records",
          author: "alice",
          date: "2026-11-01T10:00:00Z",
        },
      ],
    }),
  );
  await page.route(`**/api${root}/commit/123456789`, (route) =>
    route.fulfill({
      json: {
        message: "Add records",
        author: "alice",
        date: 1793527200,
        commit_id: "123456789",
      },
    }),
  );
  await page.route(`**/api${root}/commit/123456789/diff`, (route) =>
    route.fulfill({ json: { files: [] } }),
  );
  await page.route(`**${viewerApi}/files?*`, (route) => {
    const revision = new URL(route.request().url()).searchParams.get(
      "revision",
    );
    return route.fulfill({
      json: {
        commit: `commit-${revision}`,
        suggested_file: tar,
        preview_files: [tar, csv],
        preview_subsets: [
          {
            name: "default",
            splits: [{ name: "train", files: [tar.path, csv.path] }],
          },
        ],
      },
    });
  });
  await page.route(`**${viewerApi}/rows`, (route) => {
    const body = route.request().postDataJSON();
    expect(body.path).toBe(csv.path);
    return route.fulfill({
      json: {
        columns: ["title"],
        rows: [[body.query ? "sql-result" : `${body.revision}-${body.offset}`]],
        total_rows: 2,
        has_more: !body.query && body.offset === 0,
        sample_rows: 2,
      },
    });
  });

  const tabs = page.getByRole("navigation", { name: "数据集详情" });
  const tabEdges = () =>
    tabs.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return [left, right];
    });
  const header = page.locator("#dataset-repository-header");
  const toggleHeader = tabs.getByRole("button", { name: /仓库页头$/ });
  const workspace = () => tabs.getByRole("link", { name: "数据工作台" });
  const overview = () => tabs.getByRole("link", { name: "概览", exact: true });
  const viewer = page.getByRole("region", { name: "数据集查看器" });
  await page.setViewportSize({ width: 1590, height: 820 });
  await page.goto(root);
  const readmeError = page
    .getByRole("alert")
    .filter({ hasText: "暂时无法读取 README.md。" });
  await expect(readmeError).toBeVisible();
  await readmeError.getByRole("button", { name: "重试" }).click();
  await expect(page.getByRole("heading", { name: "实际文档" })).toBeVisible();
  await page.getByRole("button", { name: "查看元数据" }).click();
  await expect(page).toHaveURL(/tab=metadata$/);
  await expect(page.getByRole("heading", { name: /数据字段/ })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "string", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(csv.path, { exact: true })).toBeVisible();
  const overviewEdges = await tabEdges();
  const field = page.getByRole("button", { name: "label", exact: true });
  await field.press("Enter");
  await expect(
    page.getByRole("region", { name: "label 字段统计" }),
  ).toContainText("类别分布");
  const filter = page.getByPlaceholder("搜索字段");
  await filter.fill("TITLE");
  await expect(field).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "title 字段统计" }),
  ).toBeVisible();
  await filter.clear();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await field.click();
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 1590, height: 820 });
  await workspace().click();
  await expect(header).toBeHidden();
  await expect(toggleHeader).toHaveAttribute("aria-expanded", "false");
  expect(await tabEdges()).toEqual(overviewEdges);
  await toggleHeader.press("Enter");
  await expect(header).toBeVisible();
  await toggleHeader.press("Space");
  await expect(header).toBeHidden();
  await expect(toggleHeader).toBeFocused();
  await expect(
    viewer.getByRole("cell", { name: "commit-main-0" }),
  ).toBeVisible();
  await viewer.getByRole("button", { name: "下一页" }).click();
  await expect(
    viewer.getByRole("cell", { name: "commit-main-1" }),
  ).toBeVisible();
  const sqlToggle = viewer.getByRole("button", {
    name: "SQL 查询",
    exact: true,
  });
  await expect(sqlToggle).toHaveAttribute("aria-expanded", "false");
  await sqlToggle.click();
  const grip = viewer.getByRole("separator", { name: /调整SQL 查询宽度/ });
  await expect(grip).toHaveAttribute("aria-valuenow", "360");
  await grip.press("ArrowLeft");
  await expect(grip).toHaveAttribute("aria-valuenow", "370");
  await grip.press("Enter");
  await expect(grip).toHaveAttribute("aria-valuenow", "360");
  const query = viewer.getByRole("textbox", { name: "SQL 查询" });
  const sql = "SELECT title FROM dataset";
  await query.fill(sql);
  await viewer.getByRole("button", { name: "运行查询" }).click();
  await expect(viewer.getByRole("cell", { name: "sql-result" })).toBeVisible();
  await viewer.getByRole("button", { name: /收起.*SQL/ }).click();
  await expect(sqlToggle).toBeFocused();
  await sqlToggle.click();
  await expect(query).toHaveValue(sql);
  await expect(viewer.getByRole("cell", { name: "sql-result" })).toBeVisible();
  await expect(
    viewer.getByRole("cell", { name: "commit-main-1" }),
  ).toBeVisible();

  await viewer.getByRole("combobox", { name: "版本" }).click();
  await page.getByRole("option", { name: "v1", exact: true }).click();
  await expect(page).toHaveURL(/revision=v1/);
  await expect(toggleHeader).toHaveAttribute("aria-expanded", "false");
  await expect(viewer.getByRole("cell", { name: "commit-v1-0" })).toBeVisible();
  await expect(query).not.toHaveValue(sql);
  await viewer.getByRole("combobox", { name: "版本" }).click();
  await page.getByRole("option", { name: "main", exact: true }).click();
  await expect(
    viewer.getByRole("cell", { name: "commit-main-1" }),
  ).toBeVisible();
  await expect(query).toHaveValue(sql);
  await overview().click();
  await viewer.getByRole("button", { name: "样本预览" }).click();
  await expect(viewer.getByLabel("数据预览")).toHaveCount(0);
  await workspace().click();
  await expect(toggleHeader).toHaveAttribute("aria-expanded", "false");
  await expect(header).toBeHidden();
  await toggleHeader.press("Enter");
  await expect(header).toBeVisible();
  await overview().click();
  await expect(
    viewer.getByRole("button", { name: "样本预览" }),
  ).toHaveAttribute("aria-expanded", "false");
  await viewer.getByRole("button", { name: "样本预览" }).click();

  await page.goto(`${root}/tree/v1/data`);
  await expect(header).toBeVisible();
  expect(await tabEdges()).toEqual(overviewEdges);
  const folderPath = page.getByRole("navigation", { name: "目录路径" });
  await expect(folderPath.getByText("data", { exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await folderPath.getByRole("button", { name: "根目录", exact: true }).click();
  await expect(page).toHaveURL(/tree\/v1$/);
  await page.getByRole("button", { name: "data", exact: true }).click();
  await expect(page).toHaveURL(/tree\/v1\/data$/);
  await expect(page.getByRole("button", { name: "archive.tar" })).toBeVisible();
  await page.getByRole("button", { name: "加载更多" }).click();
  await expect(page.getByRole("button", { name: "extra.csv" })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "搜索当前目录" });
  await search.fill("csv");
  await expect(page.getByRole("button", { name: "archive.tar" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "上传文件" })).toHaveCount(0);
  await page.getByRole("link", { name: "提交记录", exact: true }).click();
  await expect(page).toHaveURL(/commits\/v1$/);
  expect(await tabEdges()).toEqual(overviewEdges);
  await expect(
    page.locator('.mc-history-scroll time[datetime^="2026-11-01"]'),
  ).toBeVisible();
  const timeline = page.getByLabel("版本历史");
  await expect(
    timeline.getByRole("link", { name: "Add records" }),
  ).toBeVisible();
  await expect(timeline.getByRole("table")).toBeVisible();
  await timeline.getByRole("button", { name: "复制提交编号 12345678" }).click();
  await expect(page).toHaveURL(/commits\/v1$/);
  await page.getByRole("link", { name: /^文件/ }).click();
  await expect(page).toHaveURL(/tree\/v1\/data$/);
  await expect(search).toHaveValue("csv");
  await expect(page.getByRole("button", { name: "extra.csv" })).toBeVisible();

  await page.getByRole("button", { name: /点击切换到深色/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await workspace().click();
  await sqlToggle.click();
  const drawer = page.getByRole("dialog", { name: "SQL 查询" });
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(sqlToggle).toBeFocused();
  await expect(viewer.getByRole("columnheader", { name: "title" })).toHaveCSS(
    "border-bottom-width",
    "1px",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  authenticate();
  await page.setViewportSize({ width: 1590, height: 820 });
  await page.goto(`${root}/tree/v1/data`);
  const upload = page.getByRole("button", { name: "上传文件" });
  const more = page.getByRole("button", { name: "更多文件操作" });
  await expect(upload).toBeVisible();
  for (const action of [search, more, upload]) {
    const box = (await action.boundingBox())!;
    const row = (await search.boundingBox())!;
    expect(box.y + box.height / 2).toBeCloseTo(row.y + row.height / 2, 0);
  }
  await more.click();
  await expect(page.getByText("删除文件夹", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await upload.click();
  await expect(page).toHaveURL(/upload\/v1$/);

  await page.goto(`${root}/commits/v1`);
  await timeline.getByRole("link", { name: "Add records" }).click();
  await expect(page).toHaveURL(/commit\/123456789\?revision=v1$/);
  await expect(
    page.getByRole("link", { name: /全部提交记录/ }),
  ).toHaveAttribute("href", root + "/commits/v1");
  await expect(
    page.getByRole("heading", { name: "Add records" }),
  ).toBeVisible();
  await expect(
    page.locator(".repo-qualified-name").getByRole("link", { name: "demo" }),
  ).toHaveAttribute("href", root);
  await expect(page.locator(".el-breadcrumb")).toHaveCount(0);
  await page.getByRole("button", { name: "重置到此状态" }).click();
  const dialog = page.getByRole("dialog", { name: "重置分支到此提交" });
  await expect(dialog.getByText("目标分支")).toBeVisible();
  await dialog.getByRole("button", { name: "取消" }).click();
  await page.getByRole("link", { name: "提交记录", exact: true }).click();
  await expect(page).toHaveURL(/commits\/v1$/);
});
