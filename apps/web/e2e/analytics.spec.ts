import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("report"), owner = `${id}@example.test`, viewer = `${id}-v@example.test`, designer = `${id}-d@example.test`, starter = `${id}-s@example.test`;
let tenant: { id: string; slug: string }, small: { id: string; slug: string };
const home = () => `/app/${tenant.slug}/modules/analytics`;
const tile = (p: Page, name: string) => p.locator("dl > div").filter({ has: p.getByText(name, { exact: true }) });

test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "professional", `Kaveri ${id}`); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer"); await join(tenant.id, await account(designer, "Dev Designer"), "graphic_designer"); small = await workspace(await account(starter, "Sam Starter"), "starter", `Small ${id}`);
  const [a] = await sql("insert into brands (tenant_id, name) values ($1, 'Kaveri Homes') returning id", [tenant.id]); const [b] = await sql("insert into brands (tenant_id, name) values ($1, 'Kaveri Interiors') returning id", [tenant.id]);
  const add = (brand: string | undefined, kind: string, source: string, days: number, value: number | null, n: number, campaign = "") => sql(`insert into leads (tenant_id, brand_id, name, phone, phone_key, source, campaign, stage_id, value_minor, created_at, stage_changed_at)
    select $1, $2, 'Lead', '9840000000', '91984' || lpad((random()*1e7)::int::text, 7, '0'), $4, $8, (select id from lead_stages where tenant_id = $1 and kind = $3 order by sort_order limit 1), $6, now() - ($5 + g % 4) * interval '1 day', now() - $5 * interval '1 day' from generate_series(1, $7::int) g`, [tenant.id, brand, kind, source, days, value, n, campaign]);
  await add(a!.id, "open", "meta_ads", 2, null, 8, "Diwali offer"); await add(a!.id, "open", "google_ads", 9, null, 5); await add(a!.id, "won", "meta_ads", 12, 250000000, 2, "Diwali offer"); await add(b!.id, "open", "phone", 5, null, 3); await add(a!.id, "open", "phone", 40, null, 9);
});

test("spend typed in by hand turns into a cost per lead", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await expect(tile(page, "New leads")).toContainText("18"); await expect(tile(page, "New leads")).toContainText("Up 100%"); await expect(tile(page, "Cost per lead")).toContainText("Needs your spend"); await expect(tile(page, "Advertising spend")).toContainText("Not entered");
  await page.getByRole("link", { name: "Advertising spend" }).click(); await page.waitForURL(/spend$/); await page.getByLabel("Brand").selectOption({ label: "Kaveri Homes" }); await page.getByLabel("Amount in rupees").fill("lots"); await page.getByRole("button", { name: "Add spend" }).click(); await expect(page.getByText("Enter the amount in rupees, such as 25,000.")).toBeVisible();
  const day = (n: number) => new Date(Date.now() + 330 * 60_000 - n * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Amount in rupees").fill("₹36,000"); await page.getByLabel(/^Campaign/).fill("diwali offer"); await page.getByLabel("First day").fill(day(19)); await page.getByLabel("Last day").fill(day(0)); await page.getByRole("button", { name: "Add spend" }).click(); await expect(page.getByText("Spend added.")).toBeVisible();
  await page.goto(home()); await expect(tile(page, "Cost per lead")).toContainText("₹2,000"); const row = page.getByRole("row", { name: /^Diwali offer/ }); await expect(row).toContainText("₹36,000"); await expect(row).toContainText("₹3,600"); await expect(row).toContainText("₹50,00,000"); await expect(page.getByText("Not connected")).toBeVisible();
  await page.getByRole("link", { name: "Last 7 days" }).click(); await expect(tile(page, "Advertising spend")).toContainText("₹12,600"); await expect(tile(page, "Advertising spend")).toContainText("Estimated");
});

test("dates and brands change the figures, and the file matches the page", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByRole("link", { name: "Kaveri Interiors" }).click(); await expect(tile(page, "New leads")).toContainText("3"); await expect(tile(page, "Advertising spend")).toContainText("Not entered");
  await page.goto(`${home()}?from=2030-01-01&to=2030-02-01`); await expect(page.getByText("Those dates can’t be used")).toBeVisible(); await expect(tile(page, "New leads")).toContainText("18");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download CSV" }).click()]); const csv = readFileSync(await file.path(), "utf8"); expect(csv).toMatch(/New leads,18,9,Measured/); expect(csv).toMatch(/Meta ads,10,2,5000000,36000,3600,Entered by hand/);
  expect(await sql("select 1 from audit_logs where tenant_id = $1 and action = 'report.exported'", [tenant.id])).toHaveLength(1);
  await page.goto(`${home()}?from=2021-01-01&to=2021-01-31`); await expect(page.getByText("Nothing happened in this period")).toBeVisible();
});

test("an entry can be changed and deleted", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/spend`); await page.getByRole("link", { name: "Change" }).click(); await expect(page.getByLabel("Amount in rupees")).toHaveValue("36000"); await page.getByLabel("Amount in rupees").fill("40000"); await page.getByRole("button", { name: "Save changes" }).click(); await expect(page.getByRole("cell", { name: "₹40,000" })).toBeVisible();
  page.on("dialog", (d) => d.accept()); await page.getByRole("button", { name: "Delete" }).click(); await expect(page.getByText("Nothing entered yet")).toBeVisible();
});

test("roles and plans decide who sees it, and it fits a phone", async ({ browser }) => {
  const open = async (email: string) => { const c = await browser.newContext({ viewport: { width: 360, height: 740 }, baseURL: "http://localhost:3000" }); const p = await c.newPage(); await logIn(p, email); return p; };
  const v = await open(viewer); await v.goto(home()); await expect(tile(v, "New leads")).toContainText("18"); await v.getByText("Where these numbers come from").waitFor(); expect(await v.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await expect(v.getByRole("link", { name: "Download CSV" })).toHaveCount(0); await expect(v.getByRole("heading", { name: "By person" })).toHaveCount(0);
  expect((await v.request.get(`/api/analytics/export?workspace=${tenant.slug}`)).status()).toBe(403); await v.goto(`${home()}/spend`); await expect(v.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page"); await v.context().close();
  const d = await open(designer); await d.goto(home()); await expect(d.getByText("Your role doesn’t include reports")).toBeVisible(); await d.context().close();
  const s = await open(starter); await s.goto(`/app/${small.slug}/modules/analytics`); await expect(s.getByText("Not in your plan")).toBeVisible(); expect((await s.request.get(`/api/analytics/export?workspace=${tenant.slug}`)).status()).toBe(404); await s.context().close();
});
