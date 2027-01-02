import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("poster"), owner = `${id}@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`;
let tenant: { id: string; slug: string }, brand = "", design = "";
const home = () => `/app/${tenant.slug}/modules/poster_design`;
const picture = (w: number, h: number, background: string) => sharp({ create: { width: w, height: h, channels: 3, background } }).png().toBuffer();
const status = async () => (await sql("select status, current_version_id, approved_version_id from designs where id = $1", [design]))[0] as unknown as { status: string; current_version_id: string; approved_version_id: string | null };

test.beforeAll(async () => {
  // Old jobs only: another file may be using the queue.
  await sql("delete from app.rate_limits"); await sql("update ai_providers set is_enabled = false, model = ''"); await sql("delete from ai_jobs where created_at < now() - interval '1 minute'");
  tenant = await workspace(await account(owner), "growth", `Kaveri ${id}`);
  await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer");
  await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`);
  brand = String((await sql("insert into brands (tenant_id, name, primary_color, secondary_color) values ($1, 'Kaveri Coffee', '#7a1f3d', '#e0a030') returning id", [tenant.id]))[0]!.id);
});
const editor = (page: Page) => page.getByRole("img", { name: "Poster preview" });
const ready = async (page: Page) => { await expect(editor(page).locator("svg")).toBeVisible({ timeout: 20_000 }); await expect(page.getByRole("region", { name: "Checks" })).toContainText(/Checks passed|Worth fixing/); };

test("a brand gets a logo, and files that aren’t pictures are refused", async ({ page }) => {
  await logIn(page, owner); await page.goto(`/app/${tenant.slug}/brands/${brand}`);
  const logo = page.locator("form").filter({ has: page.locator("#logo-file") });
  await logo.locator("#logo-file").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("<svg onload=alert(1)>") }); await logo.getByRole("button", { name: "Upload" }).click();
  await expect(logo.getByRole("alert")).toContainText("couldn’t read that file");
  await logo.locator("#logo-file").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await picture(400, 160, "#7a1f3d") }); await logo.getByRole("button", { name: "Upload" }).click();
  const shown = page.getByRole("img", { name: "Current logo" }); await expect(shown).toBeVisible();
  await expect.poll(() => shown.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(400);
});

test("a large photo is shrunk in the browser, so hosts with small upload limits accept it", async ({ page }) => {
  await logIn(page, owner); await page.goto(`/app/${tenant.slug}/brands/${brand}`); const form = page.locator("form").filter({ has: page.locator("#photo-file") });
  const big = await sharp({ create: { width: 3600, height: 2700, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg({ quality: 92 }).toBuffer(); expect(big.length).toBeGreaterThan(4_500_000);
  await form.locator("#photo-file").setInputFiles({ name: "large.jpg", mimeType: "image/jpeg", buffer: big });
  await expect.poll(() => form.locator("#photo-file").evaluate((e: HTMLInputElement) => e.validity.valid && e.files![0]!.size <= 4_000_000), { timeout: 30_000 }).toBe(true);
  await form.getByRole("button", { name: "Upload" }).click(); await expect(page.getByRole("img", { name: "large.jpg" })).toBeVisible();
});

test("a brief becomes three designs that print the facts exactly", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByRole("link", { name: "New poster" }).first().click();
  await expect(page.getByText("AI copywriting isn’t switched on")).toBeVisible();
  await page.locator("#photo-file").setInputFiles({ name: "beans.png", mimeType: "image/png", buffer: await picture(900, 700, "#6b3f22") }); await page.getByRole("button", { name: "Upload" }).click();
  await page.getByRole("button", { name: "Use beans.png" }).click();
  await page.getByLabel("Describe it").fill("Freshly roasted filter coffee for the festival season"); await page.getByLabel("Offer or price").fill("₹499 for 500 g"); await page.getByLabel("Phone or WhatsApp").fill("+91 98400 12345");
  await page.getByRole("button", { name: "Make three designs" }).click();
  await page.waitForURL(/poster_design\/[0-9a-f-]{36}$/); design = page.url().split("/").at(-1)!;
  await ready(page);
  await expect(page.getByRole("region", { name: "Designs to choose from" }).getByRole("button")).toHaveCount(3);
  await expect(page.getByText("They use your own words")).toBeVisible();
  // The small previews show the real logo and photo, not only the words. Full photo: the logo is top left, the photo behind.
  const [v1] = await sql("select id from design_versions where design_id = $1 and name = 'Full photo'", [design]); const shot = await (await page.request.get(`/api/designs/preview/${v1!.id}`)).body();
  const pixel = async (x: number, y: number) => [...(await sharp(shot).removeAlpha().extract({ left: Math.round(480 * x), top: Math.round(480 * y), width: 1, height: 1 }).raw().toBuffer())]; const logo = await pixel(0.15, 0.11), back = await pixel(0.8, 0.25);
  expect(logo[0]! - logo[1]!).toBeGreaterThan(60); expect(back[0]! - back[2]!).toBeGreaterThan(25);
  for (const v of await sql("select document::text d from design_versions where design_id = $1", [design])) { expect(v.d).toContain("₹499 for 500 g"); expect(v.d).toContain("+91 98400 12345"); }
  expect(String((await sql("select consumed from usage_counters where tenant_id = $1 and feature_key = 'poster_generations'", [tenant.id]))[0]!.consumed)).toBe("1");
});

test("the editor changes text, moves things, undoes, and saves", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${design}`); await ready(page);
  const layers = page.getByRole("region", { name: "Layers" }); await layers.getByRole("button", { name: "Headline", exact: true }).click();
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("Festival roast"); await expect(page.getByText("Not saved")).toBeVisible();
  const box = page.getByRole("button", { name: "Select Headline" }); const before = (await box.boundingBox())!, top = before.y + await page.evaluate(() => window.scrollY); // pressing Undo scrolls the page
  await page.mouse.move(before.x + 20, before.y + before.height / 2); await page.mouse.down(); await page.mouse.move(before.x + 60, before.y + before.height / 2 + 50, { steps: 5 }); await page.mouse.up();
  await expect.poll(async () => Math.round((await box.boundingBox())!.y - before.y)).toBeGreaterThan(30);
  await page.getByRole("button", { name: "Undo" }).click(); await expect.poll(async () => Math.abs((await box.boundingBox())!.y + await page.evaluate(() => window.scrollY) - top)).toBeLessThan(3);
  await expect(page.getByRole("button", { name: "Send for approval" })).toBeDisabled();
  await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible(); await expect(page.getByText("Not saved")).toBeHidden();
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
  await page.reload(); await ready(page); await layers.getByRole("button", { name: "Headline", exact: true }).click(); await expect(page.getByRole("textbox", { name: "Text", exact: true })).toHaveValue("Festival roast");
});

test("two people editing: the second save is refused, not lost silently", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${design}`); await ready(page);
  const [v] = await sql("select id from design_versions where design_id = $1 and id <> $2 limit 1", [design, (await status()).current_version_id]); const original = (await status()).current_version_id;
  await sql("update designs set current_version_id = $2 where id = $1", [design, v!.id]);
  await page.getByRole("button", { name: "Add text" }).click(); await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Someone else changed this after you opened it")).toBeVisible(); await expect(page.getByText("Not saved")).toBeVisible();
  await sql("update designs set current_version_id = $2 where id = $1", [design, original]);
});

test("nothing downloads until it’s approved, and an edit needs a new approval", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${design}`); await ready(page);
  expect((await page.request.get(`/api/designs/${design}/file/png`)).status()).toBe(403);
  await page.getByLabel("Note for the approver").fill("Please check the price"); await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText("Please check the price")).toBeVisible();
  await page.goto(`/app/${tenant.slug}/approvals`); await page.getByRole("button", { name: "Ask for changes" }).click(); await expect(page.getByText("Say what should change")).toBeVisible();
  await page.getByLabel("Note").fill("Looks good"); await page.getByRole("button", { name: "Approve" }).click(); await expect(page.getByText("Nothing is waiting")).toBeVisible();
  await page.goto(`${home()}/${design}`); await ready(page);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "PNG" }).click()]);
  expect(await sharp(await readFile(await file.path())).metadata()).toMatchObject({ format: "png", width: 1080, height: 1080 });
  expect((await (await page.request.get(`/api/designs/${design}/file/pdf`)).body()).subarray(0, 5).toString()).toBe("%PDF-");
  await page.getByRole("button", { name: "Add text" }).click(); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Your newer changes aren’t in it")).toBeVisible();
  const s = await status(); expect(s.status).toBe("draft"); expect(s.approved_version_id).not.toBe(s.current_version_id);
});

test("one poster in other sizes, made again when the original changes", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${design}`); await ready(page);
  const sizes = page.locator("section").filter({ has: page.getByRole("heading", { name: "Other sizes" }) });
  await sizes.getByRole("button", { name: "Make these sizes" }).click(); await expect(sizes.getByRole("alert")).toContainText("Tick at least one size");
  await sizes.getByLabel("Story or WhatsApp status").check(); await sizes.getByLabel("Facebook post").check(); await sizes.getByRole("button", { name: "Make these sizes" }).click();
  await expect(sizes.getByRole("link", { name: "Story or WhatsApp status" })).toBeVisible(); await expect(sizes.getByRole("link", { name: "Instagram square (original)" })).toBeVisible(); await expect(sizes.getByLabel("Facebook post")).toHaveCount(0);
  const rows = await sql("select d.id, d.format, v.document::text t, v.document->>'height' h from designs d join design_versions v on v.id = d.current_version_id where d.size_of = $1 order by format", [design]);
  expect(rows.map((r) => [r.format, r.h])).toEqual([["facebook_post", "630"], ["instagram_story", "1920"]]); for (const r of rows) { expect(r.t).toContain("Festival roast"); expect(r.t).toContain("₹499 for 500 g"); expect(r.t).toContain("Your text"); }
  expect(String((await sql("select consumed from usage_counters where tenant_id = $1 and feature_key = 'poster_generations'", [tenant.id]))[0]!.consumed)).toBe("1");
  await page.getByRole("button", { name: "Add text" }).click(); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(sizes.getByText("The original has changed since.")).toHaveCount(2);
  page.on("dialog", (d) => d.accept()); await sizes.getByRole("button", { name: "Make it again" }).first().click(); await expect(sizes.getByText("The original has changed since.")).toHaveCount(1);
  await sizes.getByRole("link", { name: "Story or WhatsApp status" }).click(); await expect(page.getByRole("heading", { level: 1 })).toContainText("(Story or WhatsApp status)"); await ready(page); await expect(page.getByRole("link", { name: "the original" })).toBeVisible();
  const frame = (await editor(page).boundingBox())!; expect(frame.height).toBeGreaterThan(frame.width);
});

test("a viewer can look but not edit, and another company sees nothing", async ({ browser }) => {
  const missing = (p: Page) => expect(p.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
  const version = (await status()).current_version_id; const [asset] = await sql("select id from brand_assets where tenant_id = $1 limit 1", [tenant.id]);
  const v = await (await browser.newContext()).newPage(); await logIn(v, viewer); await v.goto(`${home()}/${design}`); await ready(v);
  await expect(v.getByRole("button", { name: "Save", exact: true })).toHaveCount(0); await expect(v.getByRole("button", { name: "Archive" })).toHaveCount(0); await v.goto(`${home()}/new`); await missing(v); await expect(v.getByRole("button", { name: "Make three designs" })).toHaveCount(0);
  const x = await (await browser.newContext()).newPage(); await logIn(x, outsider);
  await x.goto(`${home()}/${design}`); await missing(x); expect(await x.content()).not.toContain("Festival roast");
  for (const u of [`/api/assets/${asset!.id}`, `/api/designs/preview/${version}`, `/api/designs/${design}/status`, `/api/designs/${design}/file/png`]) expect((await x.request.get(u)).status(), u).toBe(404);
  const document = (await sql("select document from design_versions where id = $1", [version]))[0]!.document;
  expect((await x.request.post("/api/designs/render", { data: { design, document } })).status()).toBe(404);
});

test("the poster pages fit a phone", async ({ browser }) => {
  const p = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage(); await logIn(p, owner);
  for (const u of [home(), `${home()}/new`, `${home()}/${design}`, `/app/${tenant.slug}/approvals`, `/app/${tenant.slug}/brands/${brand}`]) {
    await p.goto(u); await expect(p.getByRole("heading", { level: 1 })).toBeVisible(); await p.waitForLoadState("networkidle"); expect(await p.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(360);
  }
});

test("the platform team can see the queue and must set a budget for an outside provider", async ({ page }) => {
  const admin = `${id}-a@example.test`; await sql("insert into platform_staff (user_id, role) values ($1, 'ai_infra_admin')", [await account(admin, "Anand Admin")]);
  await logIn(page, admin); await page.goto("/admin/ai"); await expect(page.getByText("No worker is running")).toBeHidden(); await page.setViewportSize({ width: 360, height: 740 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const claude = page.locator("form").filter({ has: page.locator("#anthropic-model") }); await claude.getByLabel("Daily budget, USD").fill("5"); await claude.getByLabel("Use this provider").check(); await claude.getByRole("button", { name: "Save" }).click();
  await expect(claude.getByRole("alert")).toContainText("Enter the model name");
});

test("a size someone types, and work that survives a closed tab", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${design}`); await ready(page); const sizes = page.locator("section").filter({ has: page.getByRole("heading", { name: "Other sizes" }) });
  await sizes.getByText("Type your own size").click(); await sizes.getByLabel("Width").fill("6"); await sizes.getByLabel("Height").fill("1"); await sizes.getByLabel("Measured in").selectOption("ft"); await sizes.getByRole("button", { name: "Make these sizes" }).click(); await expect(sizes.getByRole("alert")).toContainText("at most three times");
  await sizes.getByLabel("Height").fill("3"); await sizes.getByRole("button", { name: "Make these sizes" }).click(); await expect(sizes.getByText("1829 × 914 mm is ready")).toBeVisible();
  const [made] = await sql("select d.id, v.document->>'dpi' dpi from designs d join design_versions v on v.id=d.current_version_id where d.size_of=$1 and d.format='print_1829x914'", [design]); expect(made!.dpi).toBe("68");
  await page.goto(`${home()}/${made!.id}`); await ready(page); await page.getByRole("button", { name: "Add text" }).click(); await page.waitForTimeout(1200); page.on("dialog", (d) => d.accept()); await page.reload(); await ready(page);
  await expect(page.getByText("You have changes that weren’t saved")).toBeVisible(); await page.getByRole("button", { name: "Bring them back" }).click(); await expect(page.getByText("Not saved")).toBeVisible(); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload(); await ready(page); await expect(page.getByText("You have changes that weren’t saved")).toBeHidden();
  await page.goto(`${home()}/new`); await page.getByLabel("Size", { exact: true }).selectOption("own"); await page.getByLabel("Width").fill("820"); await page.getByLabel("Height").fill("312"); await page.getByLabel("Describe it").fill("Coffee for the whole family this weekend"); await page.getByRole("button", { name: "Make three designs" }).click();
  await page.waitForURL(/poster_design\/[0-9a-f-]{36}$/); await ready(page); await expect(page.getByText("820 × 312 pixels")).toBeVisible();
});
