import { expect, test } from "@playwright/test";
import { account, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("safety"), owner = `${id}@example.test`, boss = `${id}-s@example.test`, address = `${id}-offer`;
let tenant: { id: string; slug: string }, pageId = "", token = "";
test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "professional", `Safe ${id}`); await sql("insert into platform_staff (user_id, role) values ($1, 'super_admin')", [await account(boss, "Sita Staff")]);
  const [b] = await sql("insert into brands (tenant_id, name) values ($1, 'Safe Homes') returning id", [tenant.id]), [f] = await sql("insert into lead_forms (tenant_id, brand_id, title, thanks) values ($1, $2, 'Ask us', 'We will call you.') returning id, token", [tenant.id, b!.id]); token = f!.token!;
  const content = JSON.stringify((await sql("select app.clean_page($1, $2, $3) c", [tenant.id, b!.id, JSON.stringify({ sections: [{ type: "hero", heading: "Festival offer" }] })]))[0]!.c);
  const [p] = await sql("insert into landing_pages (tenant_id, brand_id, name, slug, draft) values ($1, $2, 'Festival', $3, $4) returning id", [tenant.id, b!.id, address, content]); pageId = p!.id!;
  const [v] = await sql("insert into landing_page_versions (tenant_id, page_id, number, content) values ($1, $2, 1, $3) returning id", [tenant.id, pageId, content]); await sql("update landing_pages set published_version_id = $2, published_at = now() where id = $1", [pageId, v!.id]);
});

test("a visitor reports a page, and staff take it down and let it back", async ({ page, browser }) => {
  const visitor = await browser.newPage({ viewport: { width: 360, height: 740 } }); await visitor.goto(`/p/${address}`); await visitor.getByRole("link", { name: "Report this page" }).click();
  await visitor.getByLabel("It pretends to be another person or business").check(); await visitor.getByLabel("Tell us more").fill("This copies the page of a shop I know."); expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await visitor.getByRole("button", { name: "Send report" }).click(); await expect(visitor.getByText("Our team will look at this page")).toBeVisible({ timeout: 30_000 });
  await logIn(page, boss); await page.goto("/admin/pages"); const card = page.locator("section").filter({ hasText: `Safe ${id}` }); await expect(card.getByText("This copies the page of a shop I know.")).toBeVisible();
  await card.getByLabel("Your reason").fill("It copies another shop’s page."); await card.getByRole("button", { name: "Take the page down" }).click(); await expect(card.getByText("Taken down", { exact: true }).first()).toBeVisible();
  await visitor.goto(`/p/${address}`); await expect(visitor.getByText("Festival offer")).toHaveCount(0);
  const own = await (await browser.newContext()).newPage(); await logIn(own, owner); await own.goto(`/app/${tenant.slug}/modules/landing_pages/${pageId}`); await expect(own.getByText("Our team took this page down")).toBeVisible(); await expect(own.getByText("It copies another shop’s page.").first()).toBeVisible();
  await card.getByLabel("Your reason").fill("They changed the pictures."); await card.getByRole("button", { name: "Let them publish it again" }).click(); await expect(card.getByText("Taken down", { exact: true })).toHaveCount(0);
  await visitor.goto(`/p/${address}`); await expect(visitor.getByText("Festival offer")).toBeVisible(); await visitor.close(); await own.context().close();
});
test("a form sent without the check is refused, and a person gets through", async ({ page }) => {
  const count = async () => Number((await sql("select count(*) n from leads where tenant_id = $1", [tenant.id]))[0]!.n);
  await page.route("**/api/human", (r) => r.abort()); await page.goto(`/f/${token}`); await page.getByLabel("Your name").fill("Ravi Kumar"); await page.getByLabel("Phone").first().fill("9840012345"); for (const box of await page.getByRole("checkbox").all()) await box.check();
  const send = page.locator("form button[type=submit]"); await send.click(); await expect(page.getByText("We couldn’t check that a person sent this")).toBeVisible({ timeout: 20_000 }); expect(await count()).toBe(0);
  await page.unroute("**/api/human"); await send.click(); await expect(page.getByText("We will call you.")).toBeVisible({ timeout: 30_000 }); expect(await count()).toBe(1);
});
test("errors are listed for staff without private details", async ({ page, request }) => {
  expect((await request.post("/api/site-error", { data: { path: `/app/${tenant.slug}/leads`, message: `${id} broke for asha@example.test` } })).status()).toBe(204);
  await logIn(page, boss); await page.goto("/admin/system"); const row = page.getByRole("listitem").filter({ hasText: `${id} broke for [email]` }); await expect(row).toContainText("/app/…/leads"); await expect(page.getByText(tenant.slug)).toHaveCount(0);
  await row.getByRole("button", { name: "Mark as fixed" }).click(); await expect(row).toHaveCount(0);
  await page.context().clearCookies(); await logIn(page, owner); await page.goto("/admin/pages"); await expect(page.getByRole("heading", { name: "Reported pages" })).toHaveCount(0);
});
