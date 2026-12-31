import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";

beforeAll(async () => { await sql("delete from ai_jobs"); await sql("update ai_providers set is_enabled=true, model='m' where key='local'"); });
afterAll(async () => { await sql("update ai_providers set is_enabled=false where key='local'"); await pool.end(); });

const GOOGLE = { headlines: ["Kaveri Coffee", "Roasted this week", "Order online"], texts: ["Single estate coffee from Coorg.", "Tell us how you brew."], keywords: ['"filter coffee powder"', "[coffee beans chennai]"], negatives: ["jobs"] };
const META = { headlines: ["Fresh coffee"], texts: ["Roasted this week."], keywords: [], negatives: [] };
type Plan = { platform?: string; content?: object; daily?: number; target?: number | null; from?: number; to?: number; url?: string; goal?: string; write?: boolean; plan?: string; expected?: string; key?: string; brief?: object; name?: string; design?: string | null };
const save = async (user: string, tenant: string, brand: string, o: Plan = {}) => (await as(user, (q) => q(
  "select save_ad_plan($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,(now() at time zone 'Asia/Kolkata')::date+$11::int,(now() at time zone 'Asia/Kolkata')::date+$12::int,'{}',$13,$14,$15,$16,$17) id",
  [tenant, o.plan ?? null, o.expected ?? null, brand, o.platform ?? "google_ads", o.name ?? "Coffee search", o.goal ?? "leads", o.url ?? "https://kaveri.example/beans", o.daily ?? 50000, o.target ?? null, o.from ?? 0, o.to ?? 9, JSON.stringify(o.brief ?? { about: "Our single estate coffee" }), JSON.stringify(o.content ?? GOOGLE), o.design ?? null, o.write ?? false, o.key ?? randomUUID()])))[0]!.id as string;
const plan = async (id: string) => (await sql("select * from ad_plans where id=$1", [id]))[0]!;
const submit = async (id: string, user: string) => (await as(user, async (q) => q("select submit_ad_plan($1,$2,'') id", [id, (await plan(id)).revision])))[0]!.id as string;
const decide = (a: string, user: string, yes = true) => as(user, (q) => q("select decide_approval($1,$2,'Looks right')", [a, yes]));
const running = (id: string, user: string, on: boolean) => as(user, (q) => q("select record_ad_running($1,$2)", [id, on]));
const result = async (id: string, user: string, from: number, to: number, rupees: number, shown = 1000, clicks = 50, results = 1, entry: string | null = null) => (await as(user, (q) => q("select save_ad_results($1,$2,(now() at time zone 'Asia/Kolkata')::date-$3::int,(now() at time zone 'Asia/Kolkata')::date-$4::int,$5,$6,$7,$8) id", [id, entry, from, to, Math.round(rupees * 100), shown, clicks, results])))[0]!.id as string;
const advice = async (id: string, user: string) => (await as(user, (q) => q("select ad_advice($1) a", [id])))[0]!.a as { totals: Row; advice: Row[] };
const codes = async (id: string, user: string) => (await advice(id, user)).advice.map((x) => x.code);
async function setup() { const c = await company("growth"); return { user: c.owner.id, tenant: c.tenant, brand: await addBrand(c.owner.id, c.tenant) }; }
/** A plan that started 20 days ago, so there is a past to report on. */
async function live(o: Plan = {}) { const s = await setup(), id = await save(s.user, s.tenant, s.brand, { from: -20, to: 9, ...o }); await decide(await submit(id, s.user), s.user); await running(id, s.user, true); return { ...s, id }; }

describe("an advertising plan", () => {
  it("goes from draft to approved to running, and each step is recorded", async () => {
    const s = await setup(), key = randomUUID(), id = await save(s.user, s.tenant, s.brand, { key }); expect(await save(s.user, s.tenant, s.brand, { key })).toBe(id);
    await expect(running(id, s.user, true)).rejects.toThrow(/AD_NOT_APPROVED/); const a = await submit(id, s.user); expect((await plan(id)).status).toBe("in_review");
    await decide(a, s.user); expect((await plan(id)).status).toBe("approved"); await running(id, s.user, true); await expect(running(id, s.user, true)).rejects.toThrow(/AD_CLOSED/); await running(id, s.user, false); expect((await plan(id)).status).toBe("ended");
    expect((await sql("select action from audit_logs where tenant_id=$1 and action ~ '^(ad_plan|google_ad)' order by created_at, id", [s.tenant])).map((x) => x.action).sort()).toEqual(["ad_plan.created", "ad_plan.started", "ad_plan.stopped", "ad_plan.submitted", "google_ad.approved"]);
  });
  it("loses its approval when anything changes", async () => {
    const s = await setup(), id = await save(s.user, s.tenant, s.brand); const a = await submit(id, s.user), before = (await plan(id)).revision;
    await expect(save(s.user, s.tenant, s.brand, { plan: id, expected: randomUUID() })).rejects.toThrow(/EDIT_CONFLICT/); await save(s.user, s.tenant, s.brand, { plan: id, expected: before, daily: 900000 });
    expect((await plan(id)).status).toBe("draft"); await expect(decide(a, s.user)).rejects.toThrow(/ALREADY_DECIDED/); await decide(await submit(id, s.user), s.user);
    await save(s.user, s.tenant, s.brand, { plan: id, expected: (await plan(id)).revision, daily: 9900000 }); expect((await plan(id)).status).toBe("draft"); await expect(running(id, s.user, true)).rejects.toThrow(/AD_NOT_APPROVED/);
  });
  it("can't be changed once it is running", async () => { const s = await live(); await expect(save(s.user, s.tenant, s.brand, { plan: s.id, expected: (await plan(s.id)).revision })).rejects.toThrow(/AD_CLOSED/); await expect(as(s.user, (q) => q("select archive_ad_plan($1)", [s.id]))).rejects.toThrow(/AD_CLOSED/); });
  it.each([
    ["too few headlines", { content: { ...GOOGLE, headlines: ["One", "Two"] } }, /AD_NOT_READY/], ["no keywords", { content: { ...GOOGLE, keywords: [] } }, /AD_NOT_READY/], ["a long headline", { content: { ...GOOGLE, headlines: [...GOOGLE.headlines, "x".repeat(31)] } }, /AD_TOO_LONG/],
    ["a long description", { content: { ...GOOGLE, texts: ["x".repeat(91), "y"] } }, /AD_TOO_LONG/], ["no page to open", { url: "" }, /AD_LINK_REQUIRED/],
  ])("can be saved but not submitted with %s", async (_, o, why) => { const s = await setup(), id = await save(s.user, s.tenant, s.brand, o); await expect(submit(id, s.user)).rejects.toThrow(why); });
  it.each([
    ["repeats", { content: { ...GOOGLE, headlines: ["Same", "same"] } }, /AD_REPEATS/], ["a sixteenth headline", { content: { ...GOOGLE, headlines: Array.from({ length: 16 }, (_, i) => `H${i}`) } }, /AD_TOO_MANY/], ["a keyword Google refuses", { content: { ...GOOGLE, keywords: ["coffee, tea"] } }, /INVALID_KEYWORD/],
    ["an eleven word keyword", { content: { ...GOOGLE, keywords: ["a b c d e f g h i j k"] } }, /INVALID_KEYWORD/], ["keywords on Meta", { platform: "meta_ads", content: { ...META, keywords: ["coffee"] } }, /AD_TOO_MANY/], ["something else in it", { content: { ...GOOGLE, budget: "1" } }, /INVALID_AD/],
    ["dates in the past", { from: -9, to: -1 }, /INVALID_AD_DATES/], ["no budget", { daily: 0 }, /INVALID_AD_BUDGET/], ["a script for a link", { url: "javascript:alert(1)" }, /INVALID_AD_LINK/], ["a goal Google search doesn't have", { goal: "awareness" }, /INVALID_AD/],
  ])("refuses %s", async (_, o, why) => { const s = await setup(); await expect(save(s.user, s.tenant, s.brand, o as Plan)).rejects.toThrow(why); });
});

describe("who may do what", () => {
  it("needs someone who may spend money to approve it", async () => {
    const s = await setup(), specialist = await addMember(s.tenant, s.user, "google_ads_specialist"), manager = await addMember(s.tenant, s.user, "marketing_manager");
    await sql("insert into role_permissions (tenant_id, role_id, permission_key) select tenant_id, role_id, 'approvals.decide' from tenant_memberships where user_id=$1 on conflict do nothing", [specialist.id]);
    const id = await save(specialist.id, s.tenant, s.brand), a = await submit(id, specialist.id); await expect(decide(a, specialist.id)).rejects.toThrow(/FORBIDDEN/);
    const told = (await sql("select user_id from notifications where dedupe_key like $1", [`approval:${a}%`])).map((x) => x.user_id); expect(told).toContain(manager.id); expect(told).not.toContain(specialist.id); await decide(a, manager.id); expect((await plan(id)).status).toBe("approved");
    await expect(save(specialist.id, s.tenant, s.brand, { platform: "meta_ads", content: META })).rejects.toThrow(/FORBIDDEN/);
    const meta = await save(s.user, s.tenant, s.brand, { platform: "meta_ads", content: META }), m = await submit(meta, s.user); expect(await as(specialist.id, (q) => q("select id from ad_plans where id=$1", [meta]))).toEqual([]); expect(await as(specialist.id, (q) => q("select id from approvals where id=$1", [m]))).toEqual([]);
  });
  it("lets a specialist enter results without opening the rest of the spending", async () => {
    const s = await live(), x = await addMember(s.tenant, s.user, "google_ads_specialist"); await sql("delete from role_permissions where permission_key like 'analytics.%' and role_id=(select role_id from tenant_memberships where user_id=$1)", [x.id]);
    const mine = await result(s.id, x.id, 9, 5, 100); await as(s.user, (q) => q("select save_ad_spend($1,null,$2,'event','','2026-01-01','2026-01-02',500)", [s.tenant, s.brand])); expect((await as(x.id, (q) => q("select id from ad_spend where tenant_id=$1", [s.tenant]))).map((r) => r.id)).toEqual([mine]);
  });
});

describe("writing with AI", () => {
  const claim = async (id: string) => { await sql("update ai_jobs set status='cancelled' where status='queued' and entity_id<>$1", [id]); return (await one("select claim_ai_job('test',60)")) as Row; };
  const credits = async (t: string) => { const f = await feature(t, "ai_credits"); return [f.consumed, f.reserved]; };
  it("replaces the words and uses one credit", async () => {
    const s = await setup(), id = await save(s.user, s.tenant, s.brand, { write: true }); expect((await plan(id)).status).toBe("writing"); const j = await claim(id); expect(j).toMatchObject({ kind: "ads.write", input: { platform: "google_ads", goal: "leads" } });
    const words = { ...GOOGLE, headlines: ["A", "B", "C"] }; expect(await one("select complete_ads_job($1,$2,$3,'local')", [j.id, randomUUID(), words])).toBe(false); expect(await one("select complete_ads_job($1,$2,$3,'local')", [j.id, j.token, words])).toBe(true);
    expect(await plan(id)).toMatchObject({ status: "draft", made_with: "local", content: words }); expect(await credits(s.tenant)).toEqual([1, 0]);
  });
  it.each(["none", "cancelled", "failed"])("keeps the customer's own words and gives the credit back: %s", async (how) => {
    const s = await setup(), id = await save(s.user, s.tenant, s.brand, { write: true }); 
    if (how === "cancelled") await as(s.user, (q) => q("select cancel_ad_writing($1)", [id])); else { const j = await claim(id); await one(how === "none" ? "select complete_ads_job($1,$2,'{}','rules')" : "select fail_ai_job($1,$2,'broken',false)", [j.id, j.token]); }
    expect(await plan(id)).toMatchObject({ status: "draft", content: GOOGLE }); expect(await credits(s.tenant)).toEqual([0, 0]);
  });
});

describe("results", () => {
  it("counts in the report once, under the plan's name, however it is edited", async () => {
    const s = await live(); await expect(result(await save(s.user, s.tenant, s.brand), s.user, 3, 1, 10)).rejects.toThrow(/AD_NOT_RUNNING/);
    const e = await result(s.id, s.user, 9, 5, 100); await expect(result(s.id, s.user, 5, 4, 10)).rejects.toThrow(/AD_DAYS_OVERLAP/); await expect(result(s.id, s.user, 3, 2, 10, 5, 6)).rejects.toThrow(/INVALID_AD_RESULTS/);
    const other = await addBrand(s.user, s.tenant); await as(s.user, (q) => q("select save_ad_spend($1,$2,$3,'other','Renamed',current_date-9,current_date-8,7000)", [s.tenant, e, other]));
    expect((await sql("select brand_id, source, campaign, amount_minor::int, results::int from ad_spend where id=$1", [e]))[0]).toEqual({ brand_id: s.brand, source: "google_ads", campaign: "Coffee search", amount_minor: 7000, results: 1 });
    await as(s.user, (q) => q("select delete_ad_results($1,$2)", [s.id, e])); expect((await advice(s.id, s.user)).totals.spend).toBe(0);
  });
  it("two people entering the same days at once leave one entry", async () => { const s = await live(); const r = await Promise.allSettled([1, 2, 3].map(() => result(s.id, s.user, 9, 5, 100))); expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1); });
  it("says nothing about quality until there is a week to go on", async () => { const s = await live({ target: 20000 }); await result(s.id, s.user, 9, 6, 1500, 5000, 100, 0); expect(await codes(s.id, s.user)).toEqual(["early"]); });
  it.each([
    ["nothing from three times the target", 3500, 0, "nothing"], ["far too few", 5000, 10, "dear"], ["a little too few, which may be luck", 5000, 18, null], ["about right", 5000, 25, null], ["far more than expected", 5000, 45, "cheap"],
  ])("judges cost against the customer's target: %s", async (_, rupees, results, code) => { const s = await live({ target: 20000 }); await result(s.id, s.user, 14, 5, rupees, 9000, 300, results); expect(await codes(s.id, s.user)).toEqual(code ? [code] : []); });
  it("leaves the last three days out, because results arrive late", async () => { const s = await live({ target: 20000 }); await result(s.id, s.user, 14, 3, 5000, 9000, 300, 25); await result(s.id, s.user, 2, 0, 1500, 2000, 70, 0); expect(await codes(s.id, s.user)).toEqual([]); });
  it("notices spending faster or slower than planned, and past the total", async () => {
    const s = await live(); await result(s.id, s.user, 14, 5, 6000); expect(await codes(s.id, s.user)).toEqual(["fast"]); await result(s.id, s.user, 4, 4, 10000); expect(await codes(s.id, s.user)).toEqual(["over_total", "fast"]);
    const t = await live(); await result(t.id, t.user, 14, 5, 2000); expect(await codes(t.id, t.user)).toEqual(["slow"]);
  });
  it("calls an ad tired only when the fall is more than chance", async () => {
    const s = await live(); await result(s.id, s.user, 14, 8, 3500, 10000, 300, 5); const e = await result(s.id, s.user, 7, 1, 3500, 10000, 150, 5); expect((await advice(s.id, s.user)).advice).toMatchObject([{ code: "tired", before: 3, now: 1.5 }]);
    await result(s.id, s.user, 7, 1, 3500, 10000, 280, 5, e); expect(await codes(s.id, s.user)).toEqual([]);
  });
  it("reminds them to stop an ad whose dates have passed", async () => { const s = await live(); await sql("update ad_plans set from_day=current_date-30, to_day=current_date-10, live_at=now()-interval '30 days' where id=$1", [s.id]); expect(await codes(s.id, s.user)).toEqual(["past_end", "stale"]); });
});
