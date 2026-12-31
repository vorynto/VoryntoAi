import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { account, blockSupabase, envValue, join, logIn, sql, unique, workspace } from "./helpers";
/* The media library, with files really going to storage, and the search box. */
test.describe.configure({ mode: "serial" });
const id = unique("media"), owner = `${id}@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`; let tenant: { id: string; slug: string }, brand = ""; const home = () => `/app/${tenant.slug}`;
const wav = (n = 16_000) => { const b = Buffer.alloc(44 + n); b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40); b.fill(128, 44); return b; };
test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "professional", `Annam ${id}`); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer"); await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`);
  brand = String((await sql("insert into brands (tenant_id, name) values ($1, 'Annam Bakery') returning id", [tenant.id]))[0]!.id);
});

test("files are added together, checked, played, tagged, found and deleted", async ({ page }) => {
  await blockSupabase(page); const refused: string[] = []; page.on("console", (m) => { if (/Content Security Policy/.test(m.text())) refused.push(m.text()); });
  await logIn(page, owner); await page.goto(`${home()}/media`); await page.getByLabel("New folder").fill("Diwali"); await page.getByRole("button", { name: "Add folder" }).click(); await page.waitForURL(/folder=/); await expect(page.getByRole("combobox", { name: "Folder" })).not.toHaveValue("");
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#c98" } }).jpeg().toBuffer();
  await page.locator("#files").setInputFiles([{ name: "Sweet box.jpg", mimeType: "image/jpeg", buffer: photo }, { name: "Jingle.wav", mimeType: "audio/x-wav", buffer: wav() }, { name: "Price list.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") }, { name: "Fake.mp4", mimeType: "video/mp4", buffer: Buffer.from("<script>alert(1)</script>") }, { name: "page.html", mimeType: "text/html", buffer: Buffer.from("<b>") }]);
  await page.getByRole("button", { name: "Upload", exact: true }).click(); await expect(page.getByText("Say what gives you the right to use these files.")).toBeVisible(); await page.getByLabel("Right to use").selectOption("own"); await page.getByRole("button", { name: "Upload", exact: true }).click();
  const uploads = page.getByRole("list", { name: "Uploads" }); await expect(uploads.getByText("Added", { exact: true })).toHaveCount(3, { timeout: 20_000 }); await expect(uploads.getByText("That file isn’t what its name says")).toBeVisible(); await expect(uploads.getByText("We can’t store this kind of file.")).toBeVisible();
  const files = page.getByRole("list", { name: "Files" }); await expect(files.getByRole("link")).toHaveCount(3); expect(await sql("select kind, status, rights, folder_id is not null inside, hash is not null hashed from brand_assets where tenant_id=$1 order by kind", [tenant.id])).toEqual(["audio", "document", "photo"].map((kind) => ({ kind, status: "ready", rights: "own", inside: true, hashed: true })));
  await page.locator("#files").setInputFiles([{ name: "Again.jpg", mimeType: "image/jpeg", buffer: photo }, { name: "Again.wav", mimeType: "audio/wav", buffer: wav() }]); await page.getByLabel("Right to use").selectOption("own"); await page.getByRole("button", { name: "Upload", exact: true }).click(); await expect(uploads.getByText("It’s called “Sweet box.jpg”")).toBeVisible(); await expect(uploads.getByText("This brand already has the same file.")).toBeVisible();
  await files.getByRole("link", { name: /Jingle/ }).click(); await page.waitForURL(/media\/[0-9a-f-]{36}$/); await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.duration)).toBe(2);
  await page.getByLabel("Tags").fill("Festival, radio"); await page.getByLabel("Name", { exact: true }).fill("Diwali jingle"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible();
  const [got] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]); expect(got.suggestedFilename()).toBe("Diwali jingle.wav"); expect(readFileSync((await got.path())!).equals(wav())).toBe(true);
  await page.getByRole("link", { name: "#festival" }).click(); await expect(files.getByRole("link")).toHaveCount(1); await page.goto(`${home()}/media?q=radio`); await expect(files.getByRole("link", { name: /Diwali jingle/ })).toBeVisible(); await page.goto(`${home()}/media?q=${encodeURIComponent('a",b){}%')}`); await expect(page.getByText("Nothing matches")).toBeVisible();
  await page.goto(`${home()}/media?kind=audio`); await files.getByRole("link").click(); await page.waitForURL(/media\/[0-9a-f-]{36}$/); page.once("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Delete file" }).click(); await page.waitForURL(/\/media$/); await expect(files.getByRole("link")).toHaveCount(2);
  const left = await sql("select name from storage.objects where bucket_id='brand-media' and name like $1", [`${tenant.id}/%`]); expect(left).toHaveLength(1); expect(refused).toEqual([]);
});

test("a large file goes in pieces, and carries on after the connection drops", async ({ page }) => {
  await blockSupabase(page); let pieces = 0; await page.route("**/files/upload/*", (r) => (r.request().method() === "PATCH" && ++pieces === 2 ? r.abort("connectionclosed") : r.continue()));
  await logIn(page, owner); await page.goto(`${home()}/media`); const big = wav(14_000_000); await page.locator("#files").setInputFiles([{ name: "Long talk.wav", mimeType: "audio/wav", buffer: big }]); await page.getByLabel("Right to use").selectOption("own"); await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByRole("list", { name: "Uploads" }).getByText("Added", { exact: true })).toBeVisible({ timeout: 30_000 }); expect(pieces).toBe(4);
  await page.getByRole("list", { name: "Files" }).getByRole("link", { name: /Long talk/ }).click(); const [got] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]); expect(readFileSync((await got.path())!).equals(big)).toBe(true);
  page.once("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Delete file" }).click(); await page.waitForURL(/\/media$/);
});
test("a picture in use can’t be deleted, and says where it is", async ({ page }) => {
  const photo = String((await sql("select id from brand_assets where tenant_id=$1 and kind='photo'", [tenant.id]))[0]!.id); await sql("insert into landing_pages (tenant_id, brand_id, name, slug, draft, asset_ids) values ($1,$2,'Festival page',$3,'{\"sections\":[]}',$4)", [tenant.id, brand, id, [photo]]);
  const design = (await sql("insert into designs (tenant_id, brand_id, name, brief, format, status) values ($1,$2,'Festival poster','{}','instagram_post','draft') returning id", [tenant.id, brand]))[0]!.id; await sql("insert into design_versions (tenant_id, design_id, number, document, asset_ids) values ($1,$2,1,'{}',$3)", [tenant.id, design, [photo]]);
  const post = (await sql("insert into social_posts (tenant_id, brand_id, title, channels) values ($1,$2,'Festival post','{facebook}') returning id", [tenant.id, brand]))[0]!.id; await sql("insert into social_post_versions (tenant_id, post_id, number, captions, asset_id) values ($1,$2,1,'{}',$3)", [tenant.id, post, photo]);
  await logIn(page, owner); await page.goto(`${home()}/media/${photo}`); for (const name of ["Festival page", "Festival poster", "Festival post"]) await expect(page.getByRole("link", { name, exact: true })).toBeVisible(); page.once("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Delete file" }).click(); await expect(page.getByText("so it can’t be deleted")).toBeVisible();
});

test("an upload that never finished gives its space back", async ({ request }) => {
  await sql("insert into brand_assets (tenant_id, brand_id, kind, name, mime, bytes, created_at) values ($1,$2,'video','Left behind','video/mp4',5000000, now() - interval '2 days'), ($1,$2,'video','Still going','video/mp4',5000000, now())", [tenant.id, brand]);
  expect((await request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } })).ok()).toBe(true); expect(await sql("select name from brand_assets where tenant_id=$1 and status='uploading'", [tenant.id])).toEqual([{ name: "Still going" }]);
});

test("search opens from anywhere, and shows people only their own company", async ({ page }) => {
  await sql("insert into tasks (tenant_id, brand_id, title, due_day, priority, repeats, made_by) values ($1,$2,'Order sweet boxes','2027-03-10','normal','none','user')", [tenant.id, brand]); await logIn(page, owner); await page.goto(`${home()}/team`);
  const box = page.getByRole("dialog", { name: "Search this workspace" }), field = box.getByRole("combobox");
  // The shortcut works once the page's scripts have loaded, which can be just after the page appears.
  await expect(async () => { await page.keyboard.press("Control+k"); await expect(field).toBeFocused({ timeout: 500 }); }).toPass({ timeout: 10_000 }); await field.fill("sweet"); await expect(box.getByRole("option", { name: /Order sweet boxes/ })).toBeVisible(); await expect(box.getByRole("option", { name: /Sweet box.jpg/ })).toBeVisible();
  await field.press("ArrowDown"); await expect(box.getByRole("option", { name: /Sweet box.jpg/ })).toHaveAttribute("aria-selected", "true"); await field.press("ArrowUp"); await field.press("Enter"); await page.waitForURL(/tasks\/[0-9a-f-]{36}$/); await expect(box).toBeHidden();
  await page.getByRole("button", { name: "Search" }).click(); await field.fill("billing"); await box.getByRole("option", { name: /Subscription and billing/ }).click(); await page.waitForURL(/billing$/);
  await page.keyboard.press("Control+k"); await field.fill("zzzz"); await expect(box.getByText("Nothing found for “zzzz”.")).toBeVisible(); await page.keyboard.press("Escape"); await expect(box).toBeHidden();
  const file = String((await sql("select id from brand_assets where tenant_id=$1 and kind='document'", [tenant.id]))[0]!.id);
  await page.context().clearCookies(); await logIn(page, viewer); await page.goto(`${home()}/media/${file}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Price list.pdf"); for (const b of ["Delete file", "Save"]) await expect(page.getByRole("button", { name: b, exact: true })).toHaveCount(0); expect((await page.request.get(`/api/assets/${file}`)).status()).toBe(200);
  await page.context().clearCookies(); expect((await page.request.get(`/api/assets/${file}`)).status()).toBe(404); await logIn(page, outsider); expect((await page.request.get(`/api/assets/${file}`)).status()).toBe(404); expect((await page.request.get(`/api/search?slug=${tenant.slug}&q=sweet`)).status()).toBe(404);
});

test("search works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await logIn(page, owner); await page.goto(home()); await page.getByRole("button", { name: "Search" }).click(); const box = page.getByRole("dialog", { name: "Search this workspace" }); await box.getByRole("combobox").fill("sweet"); await box.getByRole("option", { name: /Order sweet boxes/ }).click(); await page.waitForURL(/tasks\/[0-9a-f-]{36}$/); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
