import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

/* No model is connected here, so every chat has to work with people alone. */
let owner: { id: string; email: string }, agent: { id: string; email: string }, shop: { id: string; slug: string }; const base = () => `/app/${shop.slug}/modules/whatsapp`;
test.beforeAll(async () => {
  const e = `${unique("wa-owner")}@test.local`, a = `${unique("wa-agent")}@test.local`; owner = { id: await account(e, "Kavya Owner"), email: e }; agent = { id: await account(a, "Ravi Agent"), email: a };
  shop = await workspace(owner.id, "growth", "Kaveri Coffee WA"); await join(shop.id, agent.id, "support_executive"); await sql("insert into brands (tenant_id, name) values ($1,'Kaveri')", [shop.id]);
  await sql("insert into knowledge_facts (tenant_id, kind, title, body) values ($1,'price','Delivery charges','₹40 within 5 km')", [shop.id]);
});

test("practise a chat, answer it with a quick reply, and respect STOP", async ({ page }) => {
  await logIn(page, owner.email); await page.goto(base()); await expect(page.getByText("These are practice chats")).toBeVisible(); await page.getByRole("button", { name: "Start practising" }).click(); await expect(page.getByText("Nobody is waiting")).toBeVisible();
  await page.getByRole("link", { name: "WhatsApp settings" }).click(); await page.getByLabel("Name", { exact: true }).fill("Delivery"); await page.getByLabel("Message", { exact: true }).fill("Delivery is ₹40 within 5 km."); await page.getByRole("button", { name: "Add quick reply" }).click(); await expect(page.getByText("Added.")).toBeVisible();
  await page.goto(base()); await page.getByLabel("Customer’s name").fill("Meena"); await page.getByLabel("Their message").fill("What are your delivery charges?"); await page.getByRole("button", { name: "Start chat" }).click();
  await expect(page.getByRole("heading", { name: "Meena" })).toBeVisible(); await expect(page.getByText("₹40 within 5 km", { exact: true })).toBeVisible();
  await page.getByLabel("Quick replies").selectOption({ label: "Delivery" }); await expect(page.getByLabel("Your reply")).toHaveValue("Delivery is ₹40 within 5 km."); await page.getByRole("button", { name: "Send reply" }).click(); const list = page.getByRole("list", { name: "Messages" }); await expect(list.getByText("Delivery is ₹40 within 5 km.")).toBeVisible(); await expect(page.getByLabel("Your reply")).toHaveValue("");
  await page.getByLabel("Tags").fill("VIP, chennai"); await page.getByRole("button", { name: "Save tags" }).click(); await expect(page.getByLabel("Tags")).toHaveValue("chennai, vip"); await page.getByLabel("Note", { exact: true }).fill("Prefers mornings"); await page.getByRole("button", { name: "Add note" }).click(); await expect(list.getByText("Prefers mornings")).toBeVisible();
  await page.getByLabel("Their next message").fill("STOP"); await page.getByRole("button", { name: "Add message" }).click(); await expect(page.getByText("They wrote STOP, so nothing more can be sent")).toBeVisible(); await expect(page.getByRole("button", { name: "Send reply" })).toHaveCount(0);
});

test("with the assistant answering but no AI, the customer is told and the team is alerted", async ({ page, browser }) => {
  await logIn(page, owner.email); await page.goto(`${base()}/settings`); await page.getByLabel("Assistant answers").check(); await page.getByRole("button", { name: "Save settings" }).click(); await expect(async () => expect((await sql("select mode from whatsapp_numbers where tenant_id=$1", [shop.id]))[0]!.mode).toBe("ai")).toPass();
  await page.goto(base()); await page.getByLabel("Customer’s name").fill("Arun"); await page.getByLabel("Their message").fill("Do you roast to order?"); await page.getByRole("button", { name: "Start chat" }).click(); await expect(page.getByText("This customer needs a person")).toBeVisible(); await expect(page.getByText("Someone from our team will reply")).toBeVisible();
  const other = await (await browser.newContext()).newPage(); await logIn(other, agent.email); await other.goto(`/app/${shop.slug}/notifications`); await other.getByText("Practice: Arun is waiting for a person").click(); await other.getByLabel("Your reply").fill("Yes, every morning."); await other.getByRole("button", { name: "Send reply" }).click();
  await expect(other.getByText("This customer needs a person")).toHaveCount(0); await expect(other.getByLabel("Who answers")).toHaveValue("human"); await other.goto(`${base()}/settings`); await expect(other.getByRole("heading", { name: "WhatsApp settings" })).toHaveCount(0); await other.context().close();
});

test.describe("a connected number", () => {
  let meta: Server; const sent: { url: string; auth: string; body: { to: string; text: { body: string } } }[] = [], number = String(Date.now());
  test.beforeAll(async () => { meta = createServer((q, s) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { sent.push({ url: q.url!, auth: q.headers.authorization!, body: JSON.parse(b) }); s.setHeader("content-type", "application/json"); s.end(JSON.stringify({ messages: [{ id: `wamid.out.${number}` }] })); }); }); await new Promise<void>((r) => meta.listen(4010, "127.0.0.1", r)); });
  test.afterAll(() => { meta.close(); });
  test("a signed message arrives, and the reply goes out", async ({ page, request }) => {
    await sql("insert into whatsapp_numbers (tenant_id, brand_id, kind, name, phone, phone_number_id, waba_id, mode) select tenant_id, id, 'cloud', 'Main', '+91 98400 11111', $2, '12345', 'human' from brands where tenant_id=$1", [shop.id, number]);
    const post = (value: object, secret = "e2e-whatsapp-app-secret") => { const data = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { metadata: { phone_number_id: number }, ...value } }] }] }); return request.post("/api/whatsapp", { data, headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(data).digest("hex")}` } }); };
    const hello = { contacts: [{ profile: { name: "Lakshmi" }, wa_id: "919840054321" }], messages: [{ id: `wamid.in.${number}`, from: "919840054321", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Is the shop open?" } }] };
    expect((await post(hello, "wrong")).status()).toBe(401); expect((await post(hello)).status()).toBe(200); expect((await post(hello)).status()).toBe(200);
    expect(await (await request.get("/api/whatsapp?hub.mode=subscribe&hub.verify_token=e2e-whatsapp-verify-token&hub.challenge=42")).text()).toBe("42"); expect((await request.get("/api/whatsapp?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42")).status()).toBe(403);
    await logIn(page, owner.email); await page.goto(base()); await expect(page.getByText("These are practice chats")).toHaveCount(0); await page.getByRole("link", { name: /Lakshmi/ }).click(); await expect(page.getByRole("list", { name: "Messages" }).getByText("Is the shop open?")).toHaveCount(1); await expect(page.getByRole("link", { name: "Open their lead" })).toBeVisible();
    await page.getByLabel("Your reply").fill("Yes, until 6."); await page.getByRole("button", { name: "Send reply" }).click(); await expect.poll(() => sent.length).toBe(1); expect(sent[0]).toMatchObject({ url: `/v27.0/${number}/messages`, auth: "Bearer e2e-token", body: { to: "+919840054321", text: { body: "Yes, until 6." } } });
    await expect.poll(async () => (await sql("select status from whatsapp_messages where provider_id=$1", [`wamid.out.${number}`]))[0]?.status).toBe("sent"); await post({ statuses: [{ id: `wamid.out.${number}`, status: "read" }] }); await page.reload(); await expect(page.getByText(/, read$/)).toBeVisible();
  });
});

test("a template is written, approved for practice, and sent from a quiet chat and a lead", async ({ page }) => {
  await logIn(page, owner.email); await page.goto(base()); await page.getByRole("link", { name: "Templates" }).click(); await page.getByRole("link", { name: "New template" }).click();
  await page.getByLabel("Number", { exact: true }).selectOption({ label: "Practice, Kaveri" }).catch(() => {}); await page.getByLabel("Name", { exact: true }).fill("Order ready"); await page.getByLabel("Message", { exact: true }).fill("Hi "); await page.getByLabel("Message", { exact: true }).press("End"); await page.getByRole("button", { name: "Add a blank" }).click(); await page.getByLabel("Message", { exact: true }).press("End"); await page.getByLabel("Message", { exact: true }).pressSequentially(", your coffee is ready to collect.");
  await page.getByLabel("Example for blank 1").fill("Asha"); await expect(page.getByText("Hi Asha, your coffee is ready to collect.")).toBeVisible(); await page.getByRole("button", { name: "Create draft" }).click(); await expect(page.getByRole("heading", { level: 1, name: "Order ready" })).toBeVisible();
  page.on("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByText("WhatsApp hasn’t seen this one")).toBeVisible();
  const [c] = await sql("select c.id from whatsapp_chats c join whatsapp_numbers n on n.id = c.number_id where c.tenant_id = $1 and n.kind = 'practice' and c.name = 'Arun'", [shop.id]); await sql("update whatsapp_chats set last_in_at = now() - interval '2 days' where id = $1", [c!.id]);
  await page.setViewportSize({ width: 360, height: 740 }); await page.goto(`${base()}/${c!.id}`); await expect(page.getByText("You can send a template below.")).toBeVisible(); await expect(page.getByLabel("Blank 1")).toHaveValue("Arun"); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Send template" }).click(); await expect(page.getByRole("list", { name: "Messages" }).getByText("Hi Arun, your coffee is ready to collect.")).toBeVisible(); await page.getByRole("button", { name: "Send template" }).click(); await expect(page.getByText("They already got a template in the last 24 hours")).toBeVisible();
  const [l] = await sql("insert into leads (tenant_id, brand_id, stage_id, name, phone, phone_key, source, consent) select tenant_id, id, (select id from lead_stages where tenant_id = $1 limit 1), 'Divya', '+919840077777', '919840077777', 'phone', 'granted' from brands where tenant_id = $1 limit 1 returning id", [shop.id]);
  await page.goto(`/app/${shop.slug}/modules/crm/${l!.id}`); await expect(page.getByText("Nothing is sent to them")).toBeVisible(); await page.getByRole("button", { name: "Practise sending" }).click(); await expect(page.getByRole("heading", { level: 1, name: "Divya" })).toBeVisible(); await expect(page.getByRole("list", { name: "Messages" }).getByText("Hi Divya, your coffee")).toBeVisible();
});
