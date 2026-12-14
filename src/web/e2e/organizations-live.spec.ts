import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
const actorPath = process.env.HF_VERIFY_ACTORS;
test.skip(!actorPath, "需要显式提供隔离测试账号文件");
test.use({ trace: "off", screenshot: "off" });
const actors = actorPath ? JSON.parse(fs.readFileSync(actorPath, "utf8")) : {};
const actor = actors["verify-admin"];
const name = "ui-org-" + Date.now().toString(36);
const headers = actor ? { Authorization: "Bearer " + actor.token } : {};
test.beforeAll(async ({ request }) => {
  const r = await request.post("/org/create", {
    headers,
    data: { name, description: "组织界面验收" },
  });
  expect(r.status()).toBe(200);
  const m = await request.post(`/org/${name}/members`, {
    headers,
    data: { username: "verify-member", role: "contributor" },
  });
  expect(m.status()).toBe(200);
});
test.afterAll(async ({ request }) => {
  if (actor)
    expect((await request.delete(`/org/${name}`, { headers })).status()).toBe(
      200,
    );
});

test("组织管理员可添加、改角色、移除并创建邀请", async ({ page }) => {
  await page.addInitScript(
    (token) => localStorage.setItem("hf_token", token),
    actor.token,
  );
  await page.goto(`/organizations/${name}/members`);
  const protectedAdmin = page.getByRole("button", {
    name: "移除 verify-admin",
    exact: true,
  });
  await expect(protectedAdmin).toBeDisabled();
  await page.getByRole("button", { name: "添加已有用户" }).click();
  const addDialog = page.getByRole("dialog", { name: "添加已有用户" });
  await addDialog.getByLabel("已有用户").fill("verify-outsider");
  await addDialog
    .getByRole("button", { name: "添加成员", exact: true })
    .click();
  await expect(addDialog).toHaveCount(0);
  const role = page.getByRole("combobox", { name: "verify-outsider 的角色" });
  await role.click();
  await page.getByRole("option", {name: "写入", exact: true}).click();
  await expect(page.getByText("角色已更新", { exact: true })).toBeVisible();
  await expect(role).toHaveText("写入");
  await page
    .getByRole("button", { name: "移除 verify-outsider", exact: true })
    .click();
  await expect(role).toHaveCount(0);

  await page.getByRole("button", { name: "邀请成员", exact: true }).click();
  const inviteDialog = page.getByRole("dialog", { name: "邀请成员" });
  await inviteDialog.getByRole("tab", { name: "可重复使用的链接" }).click();
  const created = page.waitForResponse((response) =>
    response.url().endsWith("/org/" + name + "/create"),
  );
  await inviteDialog
    .getByRole("button", { name: "邀请成员", exact: true })
    .click();
  const result = await created;
  expect(result.ok()).toBeTruthy();
  expect((await result.json()).max_usage).toBe(-1);
  await expect(inviteDialog.getByLabel("邀请链接")).toBeVisible();
  await inviteDialog.getByRole("button", { name: "完成", exact: true }).click();
  await page
    .getByRole("navigation", { name: "组织功能" })
    .getByRole("link", { name: "邀请", exact: true })
    .click();
  const revoke = page.getByRole("button", { name: "撤销", exact: true });
  await revoke.click();
  await expect(revoke).toHaveCount(0);
});
for (const theme of ["light", "dark"])
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    test(`${theme} ${viewport.width} 组织顶栏与内部滚动`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize(viewport);
      await page.addInitScript(
        ({ token, theme }) => {
          localStorage.setItem("hf_token", token);
          localStorage.setItem("theme", theme);
        },
        { token: actor.token, theme },
      );
      await page.goto(`/organizations/${name}/members`);
      await expect(
        page.getByRole("heading", { name: "组织成员" }),
      ).toBeVisible();
      const nav = page.getByRole("navigation", { name: "组织功能" });
      for (const tab of ["邀请", "设置", "存储", "概览", "成员"]) {
        await nav.getByRole("link", { name: tab, exact: true }).click();
        await expect(nav).toBeVisible();
        await expect(
          page.getByRole("heading", {
            name: ["邀请", "设置", "成员"].includes(tab) ? "组织设置" : name,
            exact: true,
          }),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollHeight <= innerHeight + 1,
          ),
        ).toBeTruthy();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBeTruthy();
      }
      await expect(page.getByLabel("verify-member 的角色")).toHaveText("贡献者");
      await page.getByLabel("verify-member 的角色").click();
  await page.getByRole("option", {name: "只读", exact: true}).click();
      await expect(
        page.getByRole("status").filter({ hasText: "角色已更新" }),
      ).toBeVisible();
      await page.getByLabel("verify-member 的角色").click();
  await page.getByRole("option", {name: "贡献者", exact: true}).click();
      await expect(
        page.getByRole("status").filter({ hasText: "角色已更新" }),
      ).toBeVisible();
      await expect(page.getByLabel("verify-member 的角色")).toBeEnabled();
      await page.screenshot({
        path: path.join(
          "/tmp/khub-implementation",
          `org-${theme}-${viewport.width}.png`,
        ),
      });
      expect(errors).toEqual([]);
    });
  }
