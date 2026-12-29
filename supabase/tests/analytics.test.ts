import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
const report = (s: { tenant: string }, user: string, from: string, to: string, brand: string | null = null) => call(user, "marketing_report($1,$2,$3,$4)", [s.tenant, from, to, brand]);
async function shop(plan = "growth") { const c = await company(plan); return { ...c, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; }
type Shop = Awaited<ReturnType<typeof shop>>;
const stage = (tenant: string, kind: string) => one("select id from lead_stages where tenant_id=$1 and kind=$2 order by sort_order limit 1", [tenant, kind]);
let n = 0;
async function lead(s: Shop, at: string, o: { won?: string; value?: number; source?: string; campaign?: string; brand?: string; to?: string } = {}) {
  await sql(`insert into leads (tenant_id, brand_id, name, phone, phone_key, source, campaign, stage_id, created_at, stage_changed_at, value_minor, assigned_to) values ($1,$2,'L','x',$3,$4,$5,$6,$7,$8,$9,$10)`,
    [s.tenant, o.brand ?? s.brand, `9198${String(++n).padStart(8, "0")}`, o.source ?? "phone", o.campaign ?? "", await stage(s.tenant, o.won ? "won" : "open"), at, o.won ?? at, o.value ?? null, o.to ?? null]);
}
const spend = (s: Shop, from: string, to: string, amount: number, o: { source?: string; campaign?: string; brand?: string; id?: string; user?: string } = {}) => call(o.user ?? s.user, "save_ad_spend($1,$2,$3,$4,$5,$6,$7,$8)", [s.tenant, o.id ?? null, o.brand ?? s.brand, o.source ?? "meta_ads", o.campaign ?? "", from, to, amount]) as Promise<string>;

describe("marketing report", () => {
  it("counts leads when they arrive and sales when they are won, by the day in India", async () => {
    const s = await shop();
    await lead(s, "2026-11-01T00:00:00+05:30"); await lead(s, "2026-11-30T23:59:59+05:30"); await lead(s, "2026-10-31T23:59:59+05:30"); await lead(s, "2026-12-01T00:00:00+05:30");
    await lead(s, "2026-09-01T10:00:00+05:30", { won: "2026-11-10T10:00:00+05:30", value: 500000 }); await lead(s, "2026-11-05T10:00:00+05:30", { won: "2026-11-06T10:00:00+05:30" });
    const r = await report(s, s.user, "2026-11-01", "2026-11-30");
    expect(r.now).toMatchObject({ leads: 3, won: 2, won_value: 500000, won_without_value: 1 }); expect([r.previous_from, r.previous_to]).toEqual(["2026-10-02", "2026-10-31"]); expect(r.before).toMatchObject({ leads: 1, won: 0 });
    expect(r.days).toHaveLength(30); expect(r.days[0]).toEqual({ day: "2026-11-01", leads: 1 }); expect(r.days[29].leads).toBe(1); expect(r.days.reduce((a: number, d: { leads: number }) => a + d.leads, 0)).toBe(3);
    expect(r.channels.reduce((a: number, c: { leads: number }) => a + c.leads, 0)).toBe(r.now.leads); expect(r.channels.reduce((a: number, c: { won: number }) => a + c.won, 0)).toBe(r.now.won);
  });
  it("shares out spend that only partly falls in the period, and says so", async () => {
    const s = await shop(); await spend(s, "2026-11-01", "2026-11-30", 300000, { campaign: "Diwali" }); await spend(s, "2026-11-03", "2026-11-03", 5000, { source: "google_ads" }); await lead(s, "2026-11-02T10:00:00+05:30", { source: "meta_ads", campaign: "diwali" });
    const whole = await report(s, s.user, "2026-11-01", "2026-11-30"); expect(whole.now).toMatchObject({ spend: 305000, spend_estimated: false, spend_entries: 2 });
    const part = await report(s, s.user, "2026-11-01", "2026-11-10"); expect(part.now).toMatchObject({ spend: 105000, spend_estimated: true });
    expect(part.channels).toEqual([expect.objectContaining({ key: "meta_ads", leads: 1, spend: 100000, estimated: true }), expect.objectContaining({ key: "google_ads", leads: 0, spend: 5000, estimated: false })]);
    expect(part.campaigns).toHaveLength(1); expect(part.campaigns[0]).toMatchObject({ key: "diwali", leads: 1, spend: 100000 }); // names match whatever the capitals
    const rest = await report(s, s.user, "2026-11-11", "2026-11-30"); expect(part.now.spend + rest.now.spend).toBe(305000);
  });
  it("adds up pages and posts, and leaves out what never happened", async () => {
    const s = await shop("professional"); const p = await one(`insert into landing_pages (tenant_id, brand_id, name, slug, draft) values ($1,$2,'P',$3,'{}') returning id`, [s.tenant, s.brand, `an-${s.tenant.slice(0, 8)}`]);
    await sql("insert into landing_page_days values ($1,$2,'2026-11-02',10,2,1), ($1,$2,'2026-12-02',99,9,9)", [s.tenant, p]);
    const post = await one("insert into social_posts (tenant_id, brand_id, title, channels, status) values ($1,$2,'x','{facebook,instagram}','posted') returning id", [s.tenant, s.brand]); await sql("delete from social_deliveries where post_id=$1", [post]);
    await sql("insert into social_deliveries (tenant_id, post_id, channel, status, settled_at) values ($1,$2,'facebook','posted','2026-11-04'), ($1,$2,'instagram','skipped','2026-11-04')", [s.tenant, post]);
    const r = await report(s, s.user, "2026-11-01", "2026-11-30"); expect(r.now).toMatchObject({ views: 10, clicks: 2, enquiries: 1, posts: 1, posters: 0, leads: 0, spend: 0 }); expect(r.pages).toHaveLength(1); expect(r.posts).toEqual([{ name: "Facebook", n: 1 }]); expect(r.latest.spend).toBeNull();
  });
  it("shows each person only their own brands, and colleagues’ figures only to managers", async () => {
    const s = await shop(); const second = await addBrand(s.user, s.tenant); await lead(s, "2026-11-02T10:00:00+05:30", { to: s.user }); await lead(s, "2026-11-02T10:00:00+05:30", { brand: second }); await spend(s, "2026-11-01", "2026-11-02", 1000, { brand: second });
    expect((await report(s, s.user, "2026-11-01", "2026-11-30")).now.leads).toBe(2); expect((await report(s, s.user, "2026-11-01", "2026-11-30")).people).toHaveLength(2);
    const v = await addMember(s.tenant, s.user, "viewer", [s.brand]); const r = await report(s, v.id, "2026-11-01", "2026-11-30"); expect(r.now).toMatchObject({ leads: 1, spend: 0 }); expect(r.people).toBeNull();
    await expect(report(s, v.id, "2026-11-01", "2026-11-30", second)).rejects.toThrow(/FORBIDDEN/); expect(await as(v.id, (q) => q("select id from ad_spend"))).toEqual([]);
    const designer = await addMember(s.tenant, s.user, "graphic_designer"); await expect(report(s, designer.id, "2026-11-01", "2026-11-30")).rejects.toThrow(/FORBIDDEN/);
  });
  it("refuses unusable periods, and plans without reports", async () => {
    const s = await shop(); for (const [a, b] of [["2026-11-02", "2026-11-01"], ["2025-01-01", "2026-06-01"], [null, "2026-01-01"], ["1990-01-01", "1990-01-02"]]) await expect(report(s, s.user, a!, b!)).rejects.toThrow(/INVALID_PERIOD/);
    const small = await shop("starter"); await expect(report(small, small.user, "2026-11-01", "2026-11-30")).rejects.toThrow(/FEATURE_LOCKED/); await expect(spend(small, "2026-11-01", "2026-11-02", 100)).rejects.toThrow(/FORBIDDEN/);
  });
  it("records who downloads it, and needs the permission for that", async () => {
    const s = await shop(); const v = await addMember(s.tenant, s.user, "viewer"); const get = (u: string) => call(u, "export_marketing_report($1,'2026-11-01','2026-11-30',null)", [s.tenant]);
    await expect(get(v.id)).rejects.toThrow(/FORBIDDEN/); expect((await get(s.user)).now.leads).toBe(0); expect(await one("select count(*) from audit_logs where tenant_id=$1 and action='report.exported'", [s.tenant])).toBe(1);
  });
});
describe("advertising spend", () => {
  it("can be added, changed and deleted by people allowed to, and every change is recorded", async () => {
    const s = await shop(); const id = await spend(s, "2026-11-01", "2026-11-02", 1000); expect(await spend(s, "2026-11-01", "2026-11-02", 2500, { id })).toBe(id); expect(await one("select amount_minor from ad_spend where id=$1", [id])).toBe(2500);
    const v = await addMember(s.tenant, s.user, "viewer"), f = await addMember(s.tenant, s.user, "finance_executive"); await expect(spend(s, "2026-11-01", "2026-11-02", 5, { user: v.id })).rejects.toThrow(/FORBIDDEN/); await expect(call(v.id, "delete_ad_spend($1)", [id])).rejects.toThrow(/FORBIDDEN/);
    await spend(s, "2026-11-01", "2026-11-02", 5, { user: f.id }); await call(s.user, "delete_ad_spend($1)", [id]); expect(await one("select count(*) from ad_spend where id=$1", [id])).toBe(0);
    expect((await sql("select action from audit_logs where entity_id=$1 order by id", [id])).map((r) => r.action)).toEqual(["ad_spend.added", "ad_spend.changed", "ad_spend.deleted"]);
  });
  it("refuses bad dates and amounts, and another brand’s entry", async () => {
    const s = await shop(); const future = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    for (const [a, b] of [["2026-11-02", "2026-11-01"], ["2026-11-02", future], ["2025-01-01", "2026-06-01"], ["2001-01-01", "2001-01-02"]]) await expect(spend(s, a!, b!, 100), `${a} ${b}`).rejects.toThrow(/INVALID_SPEND_DATES/);
    for (const x of [0, -5, 100000000001]) await expect(spend(s, "2026-11-01", "2026-11-02", x)).rejects.toThrow(/INVALID_SPEND_AMOUNT/); await expect(spend(s, "2026-11-01", "2026-11-02", 5, { source: "bribes" })).rejects.toThrow(/check constraint/);
    const id = await spend(s, "2026-11-01", "2026-11-02", 100), second = await addBrand(s.user, s.tenant); const m = await addMember(s.tenant, s.user, "finance_executive", [second]);
    await expect(spend(s, "2026-11-01", "2026-11-02", 5, { id, brand: second, user: m.id })).rejects.toThrow(/NOT_FOUND/); await expect(call(m.id, "delete_ad_spend($1)", [id])).rejects.toThrow(/NOT_FOUND/);
  });
});
