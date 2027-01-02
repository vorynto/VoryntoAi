import { createServer, type Server } from "node:http";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { account, join, PASSWORD, sql, unique, workspace } from "./helpers";
/* What the phone app relies on: the website's /mobile address, used exactly as the app uses it. */
const people = { owner: `${unique("phone")}@example.test`, seller: `${unique("seller")}@example.test`, other: `${unique("other")}@example.test` };
let shop: { id: string; slug: string }, rival: { id: string; slug: string }, brand: string, sellerId: string;
// Every test signs in from this one computer. Without this, the guard against guessing would stop the tests after these.
const calm = () => sql("delete from app.rate_limits where key like 'login-ip:%'");
test.afterAll(calm);
test.beforeAll(async () => {
  await calm();
  const owner = await account(people.owner, "Meera Nair"); sellerId = await account(people.seller, "Arjun Das"); shop = await workspace(owner, "growth", "Kaveri Phones"); await join(shop.id, sellerId, "sales_executive");
  brand = ((await sql("insert into brands (tenant_id, name) values ($1,'Kaveri') returning id", [shop.id])) as unknown as { id: string }[])[0]!.id; rival = await workspace(await account(people.other), "growth", "Rival Phones");
});
const app = { "x-app-build": "1" };
const logIn = (r: APIRequestContext, email: string, password = PASSWORD) => r.post("/mobile/auth/v1/token?grant_type=password", { headers: app, data: { email, password } });
const tokenOf = async (r: APIRequestContext, email: string) => ((await (await logIn(r, email)).json()) as { access_token: string }).access_token;
const as = (token: string) => ({ ...app, authorization: `Bearer ${token}` });
const lead = (name: string, phone: string) => ({ p_tenant: shop.id, p_brand: brand, p_lead: { name, phone, email: "", city: "", interest: "", campaign: "", ad_set: "", ad: "", value_minor: null }, p_source: "phone", p_consent: "granted", p_note: "", p_assign_to: null });

test("only the app’s own requests get in", async ({ request }) => {
  expect((await request.get("/mobile/rest/v1/leads")).status()).toBe(426);
  expect((await request.get("/mobile/rest/v1/leads", { headers: app })).status()).toBe(401);
  expect((await request.get("/mobile/rest/v1/leads", { headers: as("nonsense") })).status()).toBe(401);
  const t = await tokenOf(request, people.owner); // no making accounts, no writing to tables directly, no files, nothing for administrators
  for (const path of ["auth/v1/signup", "auth/v1/admin/users", "auth/v1/token?grant_type=pkce", "rest/v1/leads", "storage/v1/object/private/x", "rest/v1/rpc/a/b"]) expect((await request.post(`/mobile/${path}`, { headers: as(t), data: {} })).status(), path).toBe(404);
  expect((await request.delete("/mobile/rest/v1/leads", { headers: as(t) })).ok()).toBe(false);
});
test("signing in, and the same words as the website when it fails", async ({ request }) => {
  const bad = await logIn(request, people.owner, "not-the-password"); expect(bad.status()).toBe(400); expect((await bad.json()).message).toBe("That email and password don’t match.");
  const ok = await logIn(request, people.owner); expect(ok.headers()["cache-control"]).toContain("no-store"); const s = await ok.json() as { access_token: string; refresh_token: string };
  expect((await request.post("/mobile/auth/v1/token?grant_type=refresh_token", { headers: app, data: { refresh_token: s.refresh_token } })).ok()).toBe(true);
});
test("a person sees their own company only, and may do only what their role allows", async ({ request }) => {
  const owner = await tokenOf(request, people.owner), seller = await tokenOf(request, people.seller), other = await tokenOf(request, people.other);
  const made = await request.post("/mobile/rest/v1/rpc/create_lead", { headers: as(owner), data: lead("Divya", "98400 55501") }); expect(made.ok(), await made.text()).toBe(true); const { id } = await made.json() as { id: string };
  const see = async (t: string) => (await (await request.get(`/mobile/rest/v1/leads?select=id&id=eq.${id}`, { headers: as(t) })).json() as unknown[]).length;
  expect([await see(owner), await see(seller), await see(other)]).toEqual([1, 0, 0]); // the seller is given only their own leads
  const wrong = await request.post("/mobile/rest/v1/rpc/create_lead", { headers: as(other), data: lead("Spy", "98400 55502") }); expect(wrong.ok()).toBe(false);
  const noName = await request.post("/mobile/rest/v1/rpc/create_lead", { headers: as(owner), data: lead("", "98400 55503") }); const { hint } = await noName.json() as { hint: string }; expect(noName.status()).toBe(400); expect(hint).toMatch(/name/i); expect(hint).not.toMatch(/[A-Z]{4,}_/);
  expect((await request.post("/mobile/rest/v1/rpc/assign_lead", { headers: as(owner), data: { p_lead: id, p_user: sellerId } })).ok()).toBe(true); expect(await see(seller)).toBe(1);
  const mine = await (await request.get(`/api/notifications?workspace=${shop.slug}&list=1`, { headers: as(seller) })).json() as { text: string; path: string; read: boolean }[]; expect(mine[0]).toMatchObject({ path: `modules/crm/${id}`, read: false });
  expect(await (await request.get(`/api/notifications?workspace=${shop.slug}&list=1`, { headers: as(other) })).json()).toEqual([]);
  expect((await request.get(`/api/notifications?workspace=${rival.slug}&list=1`, { headers: as(other) })).status()).toBe(200);
});
test.describe("alerts", () => {
  let google: Server; const sent: { auth?: string; message: { fid: string; notification: { title: string; body: string }; data: { slug: string; path: string } } }[] = [];
  test.beforeAll(async () => { google = createServer((q, s) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { s.setHeader("content-type", "application/json"); if (q.url === "/token") return s.end(JSON.stringify({ access_token: "e2e-pass", expires_in: 3600 })); sent.push({ auth: q.headers.authorization, ...(JSON.parse(b) as { message: (typeof sent)[number]["message"] }) }); return s.end("{}"); }); }); await new Promise<void>((r) => google.listen(4012, "127.0.0.1", r)); });
  test.afterAll(() => { google.close(); });
  test("reach the phone of the person they’re for, until that person signs out", async ({ request }) => {
    const owner = await tokenOf(request, people.owner), seller = await tokenOf(request, people.seller), fid = `e2e-${unique("fid")}`, go = (t: string, fn: string, data: object) => request.post(`/mobile/rest/v1/rpc/${fn}`, { headers: as(t), data });
    const on = await go(seller, "register_device", { p_address: fid, p_platform: "android" }); expect(on.ok(), await on.text()).toBe(true);
    const give = async (name: string, phone: string) => { const { id } = await (await go(owner, "create_lead", lead(name, phone))).json() as { id: string }; expect((await go(owner, "assign_lead", { p_lead: id, p_user: sellerId })).ok()).toBe(true); return id; };
    const id = await give("Kavya", "98400 55510"); await expect.poll(() => sent.length).toBe(1); expect(sent[0]).toMatchObject({ auth: "Bearer e2e-pass", message: { fid, notification: { title: "Kaveri Phones", body: "Kavya is now your lead" }, data: { slug: shop.slug, path: `modules/crm/${id}` } } });
    expect(JSON.stringify(sent[0])).not.toContain("55510"); expect((await request.post("/mobile/auth/v1/logout?scope=local", { headers: as(seller) })).ok()).toBe(true);
    await give("Nila", "98400 55511"); await expect.poll(async () => (await sql("select count(*)::int n from push_devices where address=$1", [fid]) as unknown as { n: number }[])[0]!.n).toBe(0); expect(sent.length).toBe(1);
  });
});
test("guessing passwords is stopped", async ({ request }) => {
  const email = `${unique("guess")}@example.test`; let last = 0; for (let i = 0; i < 11; i++) last = (await logIn(request, email, `guess-${i}`)).status(); expect(last).toBe(429);
});
