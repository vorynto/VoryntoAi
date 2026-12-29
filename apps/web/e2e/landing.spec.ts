import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("pages"), owner = `${id}@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`; const address = `${id}-diwali`;
let tenant: { id: string; slug: string }, page1 = "";
const home = () => `/app/${tenant.slug}/modules/landing_pages`;
const missing = (p: Page) => expect(p.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
const preview = (p: Page) => p.getByRole("region", { name: "Preview" });
const fits = async (p: Page, at: string) => expect(await p.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(360);

test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "professional", `Kaveri ${id}`); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer"); await workspace(await account(outsider, "Omar Outside"), "professional", `Other ${id}`);
  const [b] = await sql("insert into brands (tenant_id, name, primary_color) values ($1, 'Kaveri Homes', '#7a1f3d') returning id", [tenant.id]); await sql("insert into lead_forms (tenant_id, brand_id, title, thanks) values ($1, $2, 'Book a visit', 'We will call you today.')", [tenant.id, b!.id]);
});

test("a page goes from a starting point to live, with the customer’s own words and photo", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByRole("link", { name: "New page" }).click();
  await page.getByLabel("Page name").fill("Diwali offer"); await expect(page.getByLabel("Address")).toHaveValue("diwali-offer"); await page.getByLabel("Address").fill(address); await page.getByRole("button", { name: "Create page" }).click();
  await page.waitForURL(/landing_pages\/[0-9a-f-]{36}$/); page1 = page.url().split("/").at(-1)!;
  await page.getByRole("button", { name: "Publish", exact: true }).click(); await expect(page.getByText("Write a heading for the first section before you publish.")).toBeVisible(); expect((await page.request.get(`/p/${address}`)).status()).toBe(404);
  await page.getByLabel("Photo").setInputFiles({ name: "flat.jpg", mimeType: "image/jpeg", buffer: await sharp({ create: { width: 900, height: 600, channels: 3, background: "#c98" } }).jpeg().toBuffer() }); await page.getByRole("button", { name: "Upload" }).click(); await expect(page.getByText("Photo added.")).toBeVisible();
  await page.getByLabel("Main heading").fill("₹2 lakh off this Diwali"); await expect(preview(page).getByText("₹2 lakh off this Diwali")).toBeVisible(); await page.getByRole("button", { name: "Choose a picture" }).click(); await page.getByRole("button", { name: "Use flat.jpg" }).click();
  await page.getByRole("button", { name: /^List of points/ }).click(); await page.getByRole("button", { name: "Add a point" }).click(); await page.getByLabel("Point", { exact: true }).fill("Free registration"); await page.getByRole("button", { name: "Move List of points: What’s included down" }).click();
  await page.getByLabel(/WhatsApp number/).fill("98400 12345"); await page.getByRole("button", { name: "Publish", exact: true }).click(); await expect(page.getByText("Published. Visitors see this version now.")).toBeVisible(); await expect(page.getByRole("link", { name: "Open the page" })).toBeVisible(); await expect(page.getByLabel("Address")).toBeDisabled();
  await page.getByLabel(/^Title/).fill("Unfinished"); await page.getByRole("button", { name: "Save draft" }).click(); await expect(page.getByText("Visitors still see the last published version.")).toBeVisible(); await expect(page.getByText("Unpublished changes")).toBeVisible();
});

test("a visitor on a phone reads it, enquires, and becomes a lead for that campaign", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, baseURL: "http://localhost:3000" }); const v = await ctx.newPage(); const errors: string[] = []; v.on("pageerror", (e) => errors.push(e.message));
  await v.goto(`/p/${address}`); await expect(v.getByRole("heading", { level: 1 })).toHaveText("₹2 lakh off this Diwali"); expect(await v.title()).toBe("₹2 lakh off this Diwali | Kaveri Homes"); await fits(v, "public page"); await expect(v.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const photo = v.locator("main img").first(); expect(await photo.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(100); await expect(v.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", "https://wa.me/919840012345");
  await v.getByRole("link", { name: "Send an enquiry" }).click(); await v.getByLabel("Your name").fill("Ravi Kumar"); await v.getByLabel("Phone").fill("9840054321"); await v.getByLabel(/may call, message or email me/).check(); await v.getByRole("button", { name: "Send enquiry" }).click(); await expect(v.getByText("We will call you today.")).toBeVisible();
  await v.reload(); await v.waitForLoadState("networkidle"); await ctx.close(); expect(errors).toEqual([]);
  expect(await sql("select name, campaign, source, consent from leads where tenant_id = $1", [tenant.id])).toEqual([{ name: "Ravi Kumar", campaign: "Diwali offer", source: "form", consent: "granted" }]);
  await expect.poll(() => sql("select views, clicks, enquiries from landing_page_days where page_id = $1", [page1])).toEqual([{ views: 1, clicks: 0, enquiries: 1 }]);
});

test("customer comments need a confirmation, and earlier versions come back", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${page1}`); await page.getByLabel("Add a section").selectOption("testimonials"); await page.getByRole("button", { name: "Add section" }).click(); await page.getByRole("button", { name: "Add a comment" }).click();
  await page.getByLabel(/What they said/).fill("Smooth handover."); await page.getByLabel("Customer’s name").fill("Meena"); await page.getByRole("button", { name: "Publish changes" }).click(); await expect(page.getByText("Confirm that the customer comments are real")).toBeVisible();
  await page.getByLabel(/customer comments are real/).check(); await page.getByRole("button", { name: "Publish changes" }).click(); await expect(page.getByText("Published. Visitors see this version now.")).toBeVisible(); expect(await (await page.request.get(`/p/${address}`)).text()).toContain("Smooth handover.");
  page.on("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Use version 1 as the draft" }).click(); await page.waitForURL(/restored=/); await expect(preview(page).getByText("Smooth handover.")).toHaveCount(0); expect(await (await page.request.get(`/p/${address}`)).text()).toContain("Smooth handover.");
});

test("only the right people can edit, and every screen fits a phone", async ({ page }) => {
  await logIn(page, viewer); await page.goto(home()); await expect(page.getByText("Your role doesn’t include landing pages")).toBeVisible(); await page.goto(`${home()}/${page1}`); await missing(page);
  await page.context().clearCookies(); await logIn(page, outsider); await page.goto(`${home()}/${page1}`); await missing(page);
  await page.context().clearCookies(); await logIn(page, owner); await page.setViewportSize({ width: 360, height: 740 });
  for (const p of [home(), `${home()}/new`, `${home()}/${page1}`]) { await page.goto(p); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); await expect(page.locator(".animate-pulse")).toHaveCount(0); await fits(page, p); }
  await page.getByRole("button", { name: "Preview", exact: true }).click(); await expect(preview(page).getByText("₹2 lakh off this Diwali")).toBeVisible(); await fits(page, "preview");
});

test("a page comes down when it is taken offline or the workspace is suspended", async ({ page }) => {
  await sql("update tenants set status = 'suspended' where id = $1", [tenant.id]); await page.goto(`/p/${address}`); await expect(page.getByText("This page isn’t available right now")).toBeVisible(); await sql("update tenants set status = 'active' where id = $1", [tenant.id]);
  const image = (await sql("select asset_ids[1] a from landing_pages where id = $1", [page1]))[0]!.a; expect((await page.request.get(`/p/${address}/image/${image}?w=800`)).status()).toBe(200);
  await logIn(page, owner); await page.goto(`${home()}/${page1}`); page.on("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Take offline" }).click(); await expect(page.getByText("Only your team can see this draft.")).toBeVisible();
  expect((await page.request.get(`/p/${address}`)).status()).toBe(404); expect((await page.request.get(`/p/${address}/image/${image}?w=800`)).status()).toBe(404);
  await page.getByRole("button", { name: "Delete page" }).click(); await page.waitForURL((u) => u.pathname === home()); expect(await sql("select 1 from landing_pages where id = $1", [page1])).toHaveLength(0); expect(await sql("select 1 from leads where tenant_id = $1", [tenant.id])).toHaveLength(1);
});
