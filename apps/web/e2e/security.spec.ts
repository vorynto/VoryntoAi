import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { account, join, logIn, PASSWORD, sql, unique, workspace } from "./helpers";
const id = unique("safe"), owner = `${id}@example.test`, mate = `${id}-m@example.test`, staff = `${id}-s@example.test`; let t: { id: string; slug: string }, secret = "", last = 0;
/** The code an authenticator app would show. Each one works once, so wait for the next when this one was used. */
async function code(page: Page, key = secret) {
  while (Math.floor(Date.now() / 30_000) === last) await page.waitForTimeout(500); last = Math.floor(Date.now() / 30_000);
  const bits = [...key].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join(""), raw = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(last));
  const h = createHmac("sha1", raw).update(n).digest(), o = h[19]! & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const typeIn = async (page: Page) => { await page.getByLabel("Email", { exact: true }).first().fill(owner); await page.getByLabel("Password").fill(PASSWORD); await page.getByRole("button", { name: "Log in", exact: true }).click(); };
test.beforeAll(async () => { t = await workspace(await account(owner), "growth", `Safe ${id}`); await join(t.id, await account(mate, "Mala Mate"), "viewer"); await sql("insert into platform_staff (user_id, role) values ($1,'super_admin')", [await account(staff, "Fin Staff")]); });
test("set up a second step, sign in with it, lose the phone and get back in", async ({ page }) => {
  test.setTimeout(240_000); await logIn(page, owner); await page.goto(`/app/${t.slug}/settings`); await expect(page.getByLabel(/Everyone in this workspace/)).toBeDisabled(); await page.getByRole("link", { name: "set it up for yourself" }).click();
  await page.getByRole("button", { name: "Set it up" }).click(); const qr = page.getByRole("img", { name: /QR code/ }); await expect(qr).toBeVisible(); expect(await qr.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true); secret = (await page.locator("code").textContent())!;
  await page.getByLabel("6-digit code from your app").fill("000000"); await page.getByRole("button", { name: "Turn on" }).click(); await expect(page.getByText("That code isn’t right.")).toBeVisible(); await page.getByLabel("6-digit code from your app").fill(await code(page)); await page.getByRole("button", { name: "Turn on" }).click();
  const list = page.getByRole("list", { name: "Recovery codes" }).getByRole("listitem"); await expect(list).toHaveCount(8); const spare = (await list.first().textContent())!; await page.getByRole("button", { name: "I’ve saved them" }).click(); await expect(page.getByText("On", { exact: true })).toBeVisible();
  await page.goto(`/app/${t.slug}/settings`); const rule = page.getByLabel(/Everyone in this workspace/); await rule.check(); await page.locator("form").filter({ has: rule }).getByRole("button", { name: "Save" }).click(); await expect(page.locator("form").filter({ has: rule }).getByText("Saved.")).toBeVisible();
  await page.context().clearCookies(); await page.goto(`/login?next=/app/${t.slug}/team`); await typeIn(page); await page.waitForURL(/second-step/); await page.goto(`/app/${t.slug}/team`); await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  await page.getByLabel("6-digit code").fill(await code(page)); await page.getByRole("button", { name: "Continue" }).click(); await page.waitForURL(/\/team$/);
  await page.context().clearCookies(); await page.goto("/login"); await typeIn(page); await page.waitForURL(/second-step/); await page.getByText("I don’t have my phone").click(); await page.getByLabel("Recovery code").fill("1111-2222-3333"); await page.getByRole("button", { name: "Use recovery code" }).click(); await expect(page.getByText(/isn’t right, or it was already used/)).toBeVisible();
  await page.getByLabel("Recovery code").fill(spare); await page.getByRole("button", { name: "Use recovery code" }).click(); await expect(page.getByText("The second step is now off.")).toBeVisible(); await expect(page.getByRole("button", { name: "Set it up" })).toBeVisible();
});
test("a company’s rule stops a teammate until they set it up", async ({ page }) => {
  await logIn(page, mate); await page.goto(`/app/${t.slug}`); await expect(page.getByText(`Safe ${id} needs a second sign-in step`)).toBeVisible(); await page.goto("/app?all=1"); await expect(page.getByRole("link", { name: `Safe ${id}` })).toBeVisible();
});
test("staff refund part of a payment, and the customer gets a credit note", async ({ page }) => {
  const c = await workspace(await account(`${id}-c@example.test`), "starter", `Refund ${id}`); const pay = (await sql("select p.id, p.provider_payment_id ref from payments p join invoices i on i.order_id=p.order_id where i.tenant_id=$1", [c.id]))[0] as unknown as { ref: string };
  page.on("dialog", (d) => d.accept()); await logIn(page, staff); await page.goto("/admin/finance"); const row = page.getByRole("row").filter({ hasText: pay.ref }); await row.locator("summary").click(); await row.getByLabel("Amount").fill("99999999"); await row.getByLabel("Reason").fill("Cancelled early"); await row.getByRole("button", { name: "Send refund" }).click(); await expect(row.getByText(/more than what’s left/)).toBeVisible();
  await row.getByLabel("Amount").fill("118"); await row.getByRole("button", { name: "Send refund" }).click(); await expect(page.getByRole("row").filter({ hasText: "Cancelled early" }).filter({ hasText: /CN\/\d{4}/ }).first()).toBeVisible();
  await page.context().clearCookies(); await logIn(page, `${id}-c@example.test`); await page.goto(`/app/${c.slug}/billing`); await page.getByRole("row").filter({ hasText: /CN\// }).getByRole("link", { name: "View" }).click(); await expect(page.getByRole("heading", { name: "Credit note" })).toBeVisible(); await expect(page.getByText("₹118").last()).toBeVisible();
});
