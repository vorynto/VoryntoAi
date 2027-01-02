import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { account, envValue, join, logIn, mailLink, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("social"), owner = `${id}@example.test`, writer = `${id}-w@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`;
let tenant: { id: string; slug: string }, ownerId = "", brand = "", post = "";
const home = () => `/app/${tenant.slug}/modules/social`;
const row = async (p = post) => (await sql("select status, scheduled_at, current_version_id from social_posts where id = $1", [p]))[0] as unknown as { status: string; scheduled_at: Date | null; current_version_id: string };
const used = async () => Number((await sql("select coalesce(sum(consumed), 0) n from usage_counters where tenant_id = $1 and feature_key = 'scheduled_posts'", [tenant.id]))[0]!.n);
const missing = (p: Page) => expect(p.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
/** Tomorrow as a calendar shows it in India. */
const tomorrow = () => new Date(Date.now() + 330 * 60_000 + 86_400_000).toISOString().slice(0, 10);
const cron = (page: Page) => page.request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } });

test.beforeAll(async () => {
  ownerId = await account(owner); tenant = await workspace(ownerId, "growth", `Kaveri ${id}`);
  await join(tenant.id, await account(writer, "Wasim Writer"), "content_writer"); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer");
  await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`);
  brand = String((await sql("insert into brands (tenant_id, name) values ($1, 'Kaveri Coffee') returning id", [tenant.id]))[0]!.id);
});

test("a post starts from the customer’s words, with the exact details under every caption", async ({ page }) => {
  await logIn(page, writer); await page.goto(home()); await page.getByRole("link", { name: "New post", exact: true }).click();
  await expect(page.getByText("AI writing isn’t switched on")).toBeVisible(); await expect(page.getByRole("button", { name: "Write captions with AI" })).toHaveCount(0);
  await page.getByLabel("Describe it").fill("Freshly roasted filter coffee is back"); await page.getByLabel("Offer or price").fill("₹499 for 500 g"); await page.getByLabel("Phone or WhatsApp").fill("+91 98400 12345"); await page.getByLabel("Your hashtags").fill("#KaveriCoffee");
  const channels = page.getByRole("group", { name: "Channels" }); await channels.getByLabel("X", { exact: true }).check(); await channels.getByLabel("Instagram").uncheck(); await channels.getByLabel("Facebook").uncheck(); await channels.getByLabel("X", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Create the post" }).click(); await expect(page.getByText("Choose at least one channel")).toBeVisible(); await expect(page.getByLabel("Describe it")).toHaveValue(/Freshly roasted/);
  await channels.getByLabel("Instagram").check(); await channels.getByLabel("X", { exact: true }).check(); await page.getByRole("button", { name: "Create the post" }).click();
  await page.waitForURL(/social\/[0-9a-f-]{36}$/); post = page.url().split("/").at(-1)!;
  for (const c of ["Instagram", "X"]) await expect(page.getByRole("textbox", { name: c, exact: true })).toHaveValue("Freshly roasted filter coffee is back\n\n₹499 for 500 g\n+91 98400 12345\n\n#KaveriCoffee");
  expect(await used()).toBe(0);
});

test("channel rules are enforced, edits save, and a date puts it on the calendar", async ({ page }) => {
  await logIn(page, writer); await page.goto(`${home()}/${post}`);
  await expect(page.getByText("Instagram needs a picture. Choose one.")).toBeVisible(); await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByText(/Choose one and save before/)).toBeVisible();
  // The writer's role can't upload, so the photo arrives the way a designer would have added it.
  await page.context().clearCookies(); await logIn(page, owner); await page.goto(`/app/${tenant.slug}/brands/${brand}`); await page.locator("#photo-file").setInputFiles({ name: "beans.png", mimeType: "image/png", buffer: await sharp({ create: { width: 900, height: 900, channels: 3, background: "#6b3f22" } }).png().toBuffer() }); await page.locator("form").filter({ has: page.locator("#photo-file") }).getByRole("button", { name: "Upload" }).click(); await expect(page.getByText("Photo added.")).toBeVisible();
  await page.goto(`${home()}/${post}`); await page.getByRole("button", { name: "Use photo beans.png" }).click();
  const x = page.getByRole("textbox", { name: "X", exact: true }); await x.fill("a".repeat(281)); await expect(page.getByText("needs a paid X account")).toBeVisible(); await x.fill("Filter coffee is back. ₹499 for 500 g."); await expect(page.getByText("Not saved")).toBeVisible(); await expect(page.getByRole("button", { name: "Send for approval" })).toBeDisabled();
  await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible();
  await page.getByLabel("When to post it").fill(`${tomorrow()}T18:30`); await page.getByRole("button", { name: "Set the date" }).click(); await expect(page.getByRole("button", { name: "Move it" })).toBeVisible();
  expect(new Date((await row()).scheduled_at!).toISOString()).toBe(`${tomorrow()}T13:00:00.000Z`); expect(await used()).toBe(1);
  await page.goto(`${home()}?month=${tomorrow().slice(0, 7)}`); await page.getByRole("link", { name: /6:30 pm Freshly roasted/ }).first().click(); await expect(x).toHaveValue("Filter coffee is back. ₹499 for 500 g.");
});

test("two people editing: the second save is refused, not lost silently", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${post}`); await page.getByRole("textbox", { name: "X", exact: true }).fill("My version"); const before = (await row()).current_version_id;
  await sql("with v as (insert into social_post_versions (tenant_id, post_id, number, captions, asset_id) select tenant_id, post_id, number + 1, captions, asset_id from social_post_versions where id = $2 returning id) update social_posts set current_version_id = (select id from v) where id = $1", [post, before]);
  await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Someone else changed this after you opened it")).toBeVisible(); await expect(page.getByRole("textbox", { name: "X", exact: true })).toHaveValue("My version");
});

test("approval, the due reminder, and marking it posted", async ({ page, browser }) => {
  const w = await (await browser.newContext()).newPage(); await logIn(w, writer); await w.goto(`${home()}/${post}`);
  await w.getByLabel("Note for the approver").fill("Please check the price"); await w.getByRole("button", { name: "Send for approval" }).click(); await expect(w.getByText("Waiting for someone who can approve")).toBeVisible();
  await logIn(page, owner); expect((await page.request.get(`/api/posts/${post}/picture`)).status()).toBe(403);
  await page.goto(`/app/${tenant.slug}/approvals`); await expect(page.getByText("Filter coffee is back. ₹499 for 500 g.")).toBeVisible(); await expect(page.getByRole("img", { name: /Picture for/ })).toBeVisible(); await page.getByRole("button", { name: "Approve" }).click(); await expect(page.getByText("Nothing is waiting")).toBeVisible();
  await page.goto(`${home()}/${post}`); await expect(page.getByText("Scheduled", { exact: true })).toBeVisible();
  // Its time comes.
  await sql("update social_posts set scheduled_at = now() - interval '1 minute' where id = $1", [post]); expect((await cron(page)).ok()).toBe(true); expect((await cron(page)).ok()).toBe(true);
  expect(await mailLink(owner, /Time to post/)).toContain(`${home()}/${post}`); expect(await sql("select 1 from email_outbox where recipient = $1 and template = 'post_due'", [owner])).toHaveLength(1);
  await page.goto(`/app/${tenant.slug}`); await expect(page.getByRole("heading", { name: "Ready to post" })).toBeVisible(); await page.getByRole("link", { name: /Freshly roasted/ }).first().click();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]); await page.getByRole("button", { name: "Copy the X caption" }).click(); await expect(page.getByText("Copied")).toBeVisible(); expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Filter coffee is back. ₹499 for 500 g.");
  const file = await page.request.get(`/api/posts/${post}/picture`); expect(await sharp(await file.body()).metadata()).toMatchObject({ format: "jpeg", width: 900 });
  await w.goto(`${home()}/${post}`); await expect(w.getByRole("button", { name: "Copy the X caption" })).toBeVisible(); await expect(w.getByRole("button", { name: "Mark as posted" })).toHaveCount(0);
  const x = page.getByRole("listitem", { name: "X", exact: true }); await x.getByLabel("Link to the post").fill("https://x.com/kaveri/status/1"); await x.getByRole("button", { name: "Mark as posted" }).click(); await expect(x.getByRole("link", { name: "Open the post" })).toHaveAttribute("href", "https://x.com/kaveri/status/1");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  const insta = page.getByRole("listitem", { name: "Instagram" }); await insta.getByRole("button", { name: "Mark as posted" }).click(); await expect(insta.getByText(/Marked as posted by/)).toBeVisible();
  await expect.poll(async () => (await row()).status).toBe("posted"); expect(await used()).toBe(1);
});

test("a writing job goes through the queue and comes back as captions", async ({ page }) => {
  // The button is hidden without a model, so this asks the database the way the page would. The worker has no AI here and uses the customer's words.
  const brief = JSON.stringify({ message: "New winter blend from Chikmagalur", objective: "product", language: "en" });
  const [r] = await sql(`with who as (select set_config('request.jwt.claims', $1, true) c) select request_post($2,$3,null,'Winter blend',$4,'{linkedin,whatsapp}',null,null,null,null,$5) id from who`, [JSON.stringify({ sub: ownerId, role: "authenticated" }), tenant.id, brand, brief, unique("job")]);
  await logIn(page, owner); await page.goto(`${home()}/${r!.id}`); await expect(page.getByRole("textbox", { name: "LinkedIn" })).toHaveValue("New winter blend from Chikmagalur", { timeout: 20_000 }); await expect(page.getByText("No AI model was available")).toBeVisible();
  expect(Number((await sql("select coalesce(sum(consumed + reserved), 0) n from usage_counters where tenant_id = $1 and feature_key = 'ai_credits'", [tenant.id]))[0]!.n)).toBe(0);
  await page.getByRole("link", { name: "Edit the brief and write it again" }).click(); await expect(page.getByLabel("Describe it")).toHaveValue("New winter blend from Chikmagalur"); await expect(page.getByRole("group", { name: "Channels" }).getByLabel("LinkedIn")).toBeChecked();
});

test("a viewer can look but not edit, and another company sees nothing", async ({ browser }) => {
  const v = await (await browser.newContext()).newPage(); await logIn(v, viewer); await v.goto(`${home()}/${post}`); await expect(v.getByText("Filter coffee is back. ₹499 for 500 g.")).toBeVisible(); for (const b of ["Undo", "Archive", "Mark as posted"]) await expect(v.getByRole("button", { name: b })).toHaveCount(0); await v.goto(`${home()}/new`); await missing(v);
  const x = await (await browser.newContext()).newPage(); await logIn(x, outsider); await x.goto(`${home()}/${post}`); await missing(x); expect(await x.content()).not.toContain("Filter coffee is back");
  for (const u of ["status", "picture"]) expect((await x.request.get(`/api/posts/${post}/${u}`)).status(), u).toBe(404);
});

test("the social pages fit a phone", async ({ browser }) => {
  const p = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage(); await logIn(p, owner); const [draft] = await sql("select id from social_posts where tenant_id = $1 and status = 'draft' limit 1", [tenant.id]);
  for (const u of [home(), `${home()}?view=list`, `${home()}/new?date=${tomorrow()}`, `${home()}/${post}`, `${home()}/${draft!.id}`]) {
    await p.goto(u); await expect(p.getByRole("heading", { level: 1 })).toBeVisible(); await p.waitForLoadState("networkidle"); expect(await p.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(360);
  }
});
