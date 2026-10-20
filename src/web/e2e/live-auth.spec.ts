import { test, expect } from "@playwright/test";

test("real HTTP session survives a protected page reload", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.KOHAKU_WEB_LIVE !== "1",
    "Requires an isolated FastAPI instance with a disposable database",
  );
  const username = `browser-${Date.now()}`;
  const response = await request.post("/api/auth/register", {
    data: {
      username,
      email: `${username}@example.com`,
      password: "Testing-React-123",
    },
  });
  expect(response.ok()).toBeTruthy();
  await page.goto("/login");
  await page.getByPlaceholder("Enter your username").fill(username);
  await page.getByPlaceholder("Enter your password").fill("Testing-React-123");
  await page
    .locator("main")
    .getByRole("button", { name: "Login", exact: true })
    .click();
  await expect(
    page.locator("header").getByText(username, { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Settings", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("header").getByText(username, { exact: true }).first(),
  ).toBeVisible();
  const me = await page.request.get("/api/auth/me");
  expect((await me.json()).username).toBe(username);
});
