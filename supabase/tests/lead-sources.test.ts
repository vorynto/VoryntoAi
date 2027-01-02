import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
async function desk() { const c = await company("growth"); const user = c.owner.id, brand = await addBrand(user, c.tenant); return { ...c, user, brand, seller: await addMember(c.tenant, user, "sales_executive", [brand]) }; }
const add = (s: { user: string; tenant: string; brand: string }, kind = "api", to: string | null = null) => call(s.user, "save_lead_source($1,null,$2,$3,'Website',$4,true)", [s.tenant, s.brand, kind, to]) as Promise<{ id: string; key: string }>;
type In = { kind?: string; external?: string; lead?: object; from?: string; consent?: string; test?: boolean; message?: string };
const send = (c: { id: string; key: string }, o: In = {}) => one("select receive_lead($1,$2,$3,$4,$5,$6,$7,$8,$9)", [c.id, o.kind ?? "api", c.key, o.external ?? "", JSON.stringify({ name: "Ravi", phone: "9840054321", ...o.lead }), o.from ?? "", o.message ?? "", o.consent ?? "", o.test ?? false]);
const leads = (t: string) => sql("select name, source, consent, assigned_to, campaign from leads where tenant_id=$1 order by created_at", [t]);
const state = (id: string) => one("select last_result from lead_sources where id=$1", [id]);

describe("leads from outside", () => {
  it("needs the right key, shows it once, and never keeps it", async () => {
    const s = await desk(); const c = await add(s); expect(c.key).toMatch(/^[0-9a-f]{40}$/); expect(JSON.stringify(await sql("select * from lead_sources where id=$1", [c.id]))).not.toContain(c.key); await expect(as(s.user, (q) => q("select key_hash from lead_sources"))).rejects.toThrow(/permission denied/);
    expect(await send({ ...c, key: "wrong" })).toBe("unknown"); expect(await send({ ...c, key: "" })).toBe("unknown"); expect(await send({ id: s.tenant, key: c.key })).toBe("unknown"); expect(await send(c, { kind: "google_ads" })).toBe("unknown"); expect(await state(c.id)).toBeNull(); expect(await leads(s.tenant)).toEqual([]);
    const key = await call(s.user, "new_lead_source_key($1)", [c.id]); expect(await send(c)).toBe("unknown"); expect(await send({ id: c.id, key })).toBe("ok");
    expect(await call(s.user, "save_lead_source($1,$2,null,'','Shop',null,false)", [s.tenant, c.id])).toEqual({ id: c.id, key: null }); expect(await send({ id: c.id, key })).toBe("closed");
  });
  it("keeps one lead however often it is sent, and a test makes none", async () => {
    const s = await desk(); const c = await add(s, "google_ads", s.seller.id); const g = { kind: "google_ads", external: "abc", from: "phone", consent: "Google form", lead: { campaign: "Google campaign 7" } };
    expect(await send(c, { ...g, test: true })).toBe("test"); expect(await leads(s.tenant)).toEqual([]); expect(await state(c.id)).toBe("test");
    expect((await Promise.all([send(c, g), send(c, g), send(c, g)])).sort()).toEqual(["ok", "same", "same"]); expect(await leads(s.tenant)).toEqual([{ name: "Ravi", source: "google_ads", consent: "granted", assigned_to: s.seller.id, campaign: "Google campaign 7" }]);
    expect(await one("select count(*) from notifications where user_id=$1 and event='lead_new'", [s.seller.id])).toBe(1); expect(await one("select meta->>'through' from lead_activities where tenant_id=$1", [s.tenant])).toBe("Website");
  });
  it("claims no permission nobody gave, and keeps a refusal", async () => {
    const s = await desk(); const c = await add(s); expect(await send(c, { from: "nonsense" })).toBe("ok"); expect(await leads(s.tenant)).toMatchObject([{ source: "website", consent: "unknown" }]);
    await send(c, { consent: "Ticked the box" }); expect(await leads(s.tenant)).toMatchObject([{ consent: "granted" }]); await sql("update leads set consent='declined' where tenant_id=$1", [s.tenant]); await send(c, { consent: "Ticked the box", lead: { city: "Chennai" } }); expect(await sql("select consent, city from leads where tenant_id=$1", [s.tenant])).toEqual([{ consent: "declined", city: "Chennai" }]);
  });
  it("says why it turned one away", async () => {
    const s = await desk(); const c = await add(s); expect(await send(c, { external: "1", lead: { name: "", phone: "" } })).toBe("invalid"); expect(await state(c.id)).toBe("invalid"); expect(await send(c, { external: "1" })).toBe("ok");
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'leads',true,1,'test')", [s.tenant]); expect(await send(c, { external: "2", lead: { phone: "9840054322" } })).toBe("limit"); expect(await leads(s.tenant)).toHaveLength(1); expect(await one("select count(*) from email_outbox where template='lead_limit' and recipient=$1", [s.owner.email])).toBe(1);
    await sql("update subscriptions set status='expired' where tenant_id=$1", [s.tenant]); expect(await send(c, { external: "3", lead: { phone: "9840054323" } })).toMatch(/closed|limit/); await expect(add(await desk().then((d) => ({ ...d, user: d.seller.id })))).rejects.toThrow(/FORBIDDEN/);
  });
});
