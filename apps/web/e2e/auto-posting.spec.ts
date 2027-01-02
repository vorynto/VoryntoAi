import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { account, envValue, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
/* A stand-in for Meta. Nothing here has run against the real one. */
const digits = () => String(Math.floor(1e14 + Math.random() * 9e14)), page1 = digits(), insta = digits(), lead = digits();
const seen: { path: string; auth: string; body: Record<string, string>; picture?: string }[] = []; let meta: Server, owner = "", ownerId = "", shop: { id: string; slug: string }, brand = "", post = "";
const home = () => `/app/${shop.slug}/modules/social`;
const cron = (p: { request: { post: (u: string, o: object) => Promise<{ status: () => number }> } }) => p.request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } });
test.beforeAll(async () => {
  meta = createServer((req, res) => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", async () => {
    const path = req.url!.replace(/^\/v[\d.]+\//, ""), body = raw ? JSON.parse(raw) : {}, answer = (v: object, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
    if (path.startsWith("me/accounts")) return answer({ data: [{ id: page1, name: "Kaveri", access_token: "e2e-page-key" }] });
    const link = body.url ?? body.image_url, picture = link ? await fetch(link).then(async (r) => (await sharp(Buffer.from(await r.arrayBuffer())).metadata()).format) : undefined; seen.push({ path, auth: String(req.headers.authorization), body, picture });
    if (path === `${page1}/photos`) return answer({ id: "1", post_id: `${page1}_55` }); if (path === `${insta}/media`) return answer({ id: "900" }); if (path.startsWith("900?")) return answer({ status_code: "FINISHED", id: "900" });
    if (path === `${insta}/media_publish`) return answer({ error: { code: 368, message: "blocked" } }, 400);
    if (path.startsWith(`${lead}?`)) return answer({ id: lead, field_data: [{ name: "full_name", values: ["Priya Nair"] }, { name: "phone_number", values: ["+919840077777"] }, { name: "what_do_you_need?", values: ["Beans for a café"] }] });
    answer({ error: { code: 100 } }, 400); }); });
  await new Promise<void>((r) => meta.listen(4011, "127.0.0.1", () => r()));
  owner = `${unique("auto-owner")}@example.test`; ownerId = await account(owner, "Kavya Owner"); shop = await workspace(ownerId, "growth", `Kaveri ${unique("auto")}`); brand = String((await sql("insert into brands (tenant_id, name) values ($1,'Kaveri Coffee') returning id", [shop.id]))[0]!.id);
});
test.afterAll(async () => { await new Promise((r) => meta.close(r)); });
/** Its time comes. */
const due = async () => { await sql("update social_accounts set on_since = now() - interval '1 day' where tenant_id = $1", [shop.id]); await sql("update social_posts set scheduled_at = now() - interval '1 minute' where id = $1", [post]); };

test("practice shows what would happen and publishes nothing", async ({ page }) => {
  await logIn(page, owner); await page.goto(`/app/${shop.slug}/brands/${brand}`); await page.locator("#photo-file").setInputFiles({ name: "beans.png", mimeType: "image/png", buffer: await sharp({ create: { width: 900, height: 900, channels: 3, background: "#6b3f22" } }).png().toBuffer() }); await page.locator("form").filter({ has: page.locator("#photo-file") }).getByRole("button", { name: "Upload" }).click(); await expect(page.getByText("Photo added.")).toBeVisible();
  await page.goto(home()); await page.getByRole("link", { name: "Automatic posting" }).click(); await expect(page.getByText("Real accounts aren’t connected yet")).toBeVisible(); await page.getByRole("button", { name: "Start practising" }).click(); await expect(page.getByRole("listitem", { name: "Kaveri Coffee, Facebook" })).toContainText("Nothing is published");
  await page.goto(`${home()}/new`); await page.getByLabel("Describe it").fill("Fresh beans today"); const channels = page.getByRole("group", { name: "Channels" }); await channels.getByLabel("Instagram").check(); await channels.getByLabel("Facebook").check(); await page.getByRole("button", { name: "Create the post" }).click(); await page.waitForURL(/social\/[0-9a-f-]{36}$/); post = page.url().split("/").at(-1)!;
  await page.getByRole("button", { name: "Use photo beans.png" }).click(); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible(); await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByText(/^Sent by Kavya Owner/)).toBeVisible();
  await page.goto(`/app/${shop.slug}/approvals`); await page.getByRole("button", { name: "Approve" }).click(); await expect(page.getByText("Nothing is waiting")).toBeVisible(); await due(); expect((await cron(page)).status()).toBe(200);
  await page.goto(`${home()}/${post}`); await expect(page.getByText("Practised", { exact: true })).toHaveCount(2); await expect(page.getByText("Nothing was published, so post it yourself").first()).toBeVisible(); expect(seen).toHaveLength(0); expect((await sql("select status from social_posts where id=$1", [post]))[0]!.status).toBe("approved");
});

test("staff connect a Page, the company switches it on, and a due post goes out once", async ({ page, browser }) => {
  const admin = `${unique("auto-admin")}@example.test`; const adminId = await account(admin, "Anu Admin"); await sql("insert into platform_staff (user_id, role) values ($1,'super_admin')", [adminId]); await sql("insert into support_access_grants (tenant_id, user_id, reason, expires_at) values ($1,$2,'Connecting their Page', now() + interval '1 hour')", [shop.id, adminId]); const a = await (await browser.newContext()).newPage(); await logIn(a, admin); await a.goto(`/admin/companies/${shop.id}`);
  const form = a.locator("form").filter({ has: a.getByLabel("Page ID") }); await form.getByLabel("Brand").selectOption({ label: "Kaveri Coffee" }); await form.getByLabel("Page name").fill("Kaveri Coffee"); await form.getByLabel("Page ID").fill(page1); await form.getByLabel("Instagram account ID (optional)").fill(insta); await form.getByRole("button", { name: "Connect Page" }).click(); await expect(a.getByText("Connected. The company can now switch")).toBeVisible(); await a.context().close();
  await logIn(page, owner); await sql("update social_deliveries set state='idle' where post_id=$1", [post]); await page.goto(`${home()}/accounts`); page.on("dialog", (d) => void d.accept());
  for (const c of ["Facebook", "Instagram"]) { const row = page.getByRole("listitem", { name: `Kaveri Coffee, ${c}` }); await row.getByRole("button", { name: "Switch on" }).click(); await expect(row.getByText("On", { exact: true })).toBeVisible(); }
  expect(seen).toHaveLength(0); await due();
  await expect(async () => expect((await sql("select channel, status, state, error from social_deliveries where post_id=$1 order by channel", [post])).map((d) => [d.channel, d.status, d.state, d.error])).toEqual([["facebook", "posted", "idle", null], ["instagram", "pending", "failed", "meta:368"]])).toPass({ timeout: 45_000 });
  const sent = seen.filter((s) => s.path === `${page1}/photos`); expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ auth: "Bearer e2e-page-key", picture: "jpeg" }); expect(sent[0]!.body.message).toContain("Fresh beans today"); expect(seen.find((s) => s.path === `${insta}/media`)!.picture).toBe("jpeg");
  await page.goto(`${home()}/${post}`); await expect(page.getByText(/Went out by itself/)).toBeVisible(); await expect(page.getByText("Facebook has blocked posting on this account for now.")).toBeVisible(); await expect(page.locator(`a[href="https://www.facebook.com/${page1}_55"]`)).toBeVisible(); await page.goto(`/app/${shop.slug}/notifications`); await expect(page.getByText(/couldn’t go out on Instagram by itself/)).toBeVisible();
});

test("a lead from the Page’s form arrives by itself", async ({ page }) => {
  await logIn(page, owner); await page.goto(`/app/${shop.slug}/modules/crm/connections`); await page.locator("#brand-new").selectOption({ label: "Kaveri Coffee" }); await page.locator("#kind-new").selectOption({ label: "Facebook and Instagram lead forms" }); await page.locator("#name-new").fill("Our Page"); await page.getByRole("button", { name: "Add connection" }).click(); await expect(page.getByText("New leads arrive by themselves")).toBeVisible(); await expect(page.getByText("Every form on your Page is included")).toBeVisible();
  const body = JSON.stringify({ object: "page", entry: [{ id: page1, time: 1, changes: [{ field: "leadgen", value: { leadgen_id: lead, page_id: page1, form_id: "1", created_time: 1 } }] }] }), send = (key: string) => page.request.post("/api/meta", { data: Buffer.from(body), headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", key).update(body).digest("hex")}` } });
  expect((await send("wrong")).status()).toBe(401); for (let n = 0; n < 2; n++) expect((await send("e2e-meta-app-secret")).status()).toBe(200);
  expect(await (await page.request.get("/api/meta?hub.mode=subscribe&hub.verify_token=e2e-meta-verify-token&hub.challenge=42")).text()).toBe("42"); expect((await page.request.get("/api/meta?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42")).status()).toBe(403);
  await expect(async () => expect(await sql("select name, source from leads where tenant_id=$1", [shop.id])).toEqual([{ name: "Priya Nair", source: "meta_ads" }])).toPass({ timeout: 30_000 }); await page.goto(`/app/${shop.slug}/modules/crm`); await page.getByText("Priya Nair").first().click(); await expect(page.getByText("what do you need?: Beans for a café")).toBeVisible();
});
