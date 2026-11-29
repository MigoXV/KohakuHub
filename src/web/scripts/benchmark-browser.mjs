import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const url = process.env.KOHAKU_WEB_TEST_URL || "http://127.0.0.1:48888";
const baseline = process.env.KOHAKU_BASELINE_URL;
const browser = await chromium.launch({ headless: true });
const results = { date: new Date().toISOString(), samples: [], navigation: {} };
async function prepare(page) {
  await page.route("https://mcp.figma.com/**", (route) =>
    route.fulfill({ body: "" }),
  );
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("whoami") || path.endsWith("/auth/me"))
      return route.fulfill({
        status: 401,
        json: { detail: "Not authenticated" },
      });
    if (path === "/api/site-config")
      return route.fulfill({
        json: { site_name: "KohakuHub", invitation_only: false },
      });
    return route.fulfill({ json: [] });
  });
}
async function sample(base, label) {
  for (let round = 0; round < 7; round++) {
    const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      }),
      page = await context.newPage();
    await prepare(page);
    await page.addInitScript(() => {
      window.__lcp = 0;
      new PerformanceObserver((list) => {
        window.__lcp = list.getEntries().at(-1)?.startTime || 0;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await page.goto(base, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Welcome to KohakuHub" }).waitFor();
    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const resources = performance
        .getEntriesByType("resource")
        .filter((item) => new URL(item.name).pathname.startsWith("/assets/"));
      return {
        fcp_ms: performance.getEntriesByName("first-contentful-paint")[0]
          ?.startTime,
        lcp_ms: window.__lcp,
        dom_content_loaded_ms: nav.domContentLoadedEventEnd,
        js_bytes: resources
          .filter((item) => new URL(item.name).pathname.endsWith(".js"))
          .reduce((total, item) => total + item.decodedBodySize, 0),
        css_bytes: resources
          .filter((item) => new URL(item.name).pathname.endsWith(".css"))
          .reduce((total, item) => total + item.decodedBodySize, 0),
        asset_requests: resources.length,
      };
    });
    results.samples.push({ label, round, ...metrics });
    await context.close();
  }
}
if (baseline) await sample(baseline, "vue");
await sample(url, "react");
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await prepare(page);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (
    message.type() === "error" &&
    !message.text().startsWith("Failed to load resource")
  )
    errors.push(message.text());
});
await page.goto(url, { waitUntil: "networkidle" });
const session = await page.context().newCDPSession(page);
async function cycle() {
  await page
    .locator("header")
    .getByRole("link", { name: "Models", exact: true })
    .click();
  await page.getByText("Discover and share machine learning models").waitFor();
  await page
    .locator("header")
    .getByRole("button", { name: "Login", exact: true })
    .click();
  await page.getByRole("heading", { name: "Login to KohakuHub" }).waitFor();
  await page.locator('header a[href="/"]').first().click();
  await page.getByRole("heading", { name: "Welcome to KohakuHub" }).waitFor();
}
async function memory() {
  await session.send("HeapProfiler.collectGarbage");
  return {
    ...(await session.send("Runtime.getHeapUsage")),
    ...(await session.send("Memory.getDOMCounters")),
  };
}
for (let i = 0; i < 3; i++) await cycle();
const before = await memory();
for (let i = 0; i < 30; i++) await cycle();
const middle = await memory();
for (let i = 0; i < 30; i++) await cycle();
results.navigation = {
  cycles: 60,
  navigations: 180,
  before,
  middle,
  after: await memory(),
  errors,
};
results.summary = Object.fromEntries(
  ["vue", "react"]
    .filter((label) => results.samples.some((sample) => sample.label === label))
    .map((label) => {
      const samples = results.samples.filter(
        (sample) => sample.label === label,
      );
      const median = (key) =>
        samples.map((sample) => sample[key]).sort((a, b) => a - b)[3];
      return [
        label,
        Object.fromEntries(
          [
            "fcp_ms",
            "lcp_ms",
            "dom_content_loaded_ms",
            "js_bytes",
            "css_bytes",
            "asset_requests",
          ].map((key) => [key, median(key)]),
        ),
      ];
    }),
);
await writeFile(
  "/tmp/kohaku-browser-benchmark.json",
  JSON.stringify(results, null, 2) + "\n",
);
console.log(
  JSON.stringify(
    { summary: results.summary, navigation: results.navigation },
    null,
    2,
  ),
);
await browser.close();
if (errors.length) process.exitCode = 1;
