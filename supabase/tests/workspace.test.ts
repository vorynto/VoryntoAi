import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
/* Website checks, the marketing calendar and the brand guide. */
let c: Awaited<ReturnType<typeof company>>, brand: string, other: string; const me = () => c.owner.id;
type Row = Record<string, never> & { id: string; token: string; kind: string; input: Record<string, unknown>; brand: Record<string, unknown> };
const claim = async () => (await one("select claim_ai_job('test', 60)")) as Row | null;
const call = async (user: string, q: string, p: unknown[]) => (await as(user, (x) => x(`select ${q} r`, p)))[0]!.r;
const site = (url = `https://s${Math.random().toString(36).slice(2)}.example`, user = me(), b = brand) => call(user, "add_site($1,$2,$3,true)", [c.tenant, b, url]);
const site2 = (url: string | null) => call(me(), "add_site($1,$2,$3,true)", [c.tenant, brand, url]);
const check = (s: string, user = me()) => call(user, "request_site_check($1)", [s]);
const result = (codes: string[], o: object = {}) => JSON.stringify({ pages: [{ url: "https://x.example/", status: 200, title: "Home", words: 200, ms: 90, problems: codes.length }], issues: codes.map((code) => ({ code, severity: "high", count: 1, items: [{ url: "https://x.example/" }] })), answers: [{ topic: "cakes", url: null, place: null }], known: 3, stopped: null, ...o });
const finish = async (codes: string[]) => { const j = (await claim())!; expect(j.kind).toBe("site.check"); expect(await one("select complete_site_check($1,$2,$3)", [j.id, j.token, result(codes)])).toBe(true); return j; };
beforeAll(async () => { c = await company("growth"); brand = await addBrand(me(), c.tenant); other = await addBrand(me(), c.tenant); });
beforeEach(async () => { await sql("update ai_jobs set status='cancelled' where status in ('queued','running')"); await sql("update site_checks set status='cancelled' where status='running'"); await sql("delete from ai_jobs where kind='site.check'"); await sql("delete from ai_workers"); });

describe("website checks", () => {
  it("takes only a confirmed, plain web address, once for each brand", async () => {
    await expect(call(me(), "add_site($1,$2,'https://a.example',false)", [c.tenant, brand])).rejects.toThrow(/SITE_UNCONFIRMED/); await expect(call(me(), "add_site($1,$2,'https://a.example',null)", [c.tenant, brand])).rejects.toThrow(/SITE_UNCONFIRMED/);
    for (const u of ["https://a.example/path", "ftp://a.example", "https://A.example", "https://a:b@a.example", "javascript:1", null]) await expect(site2(u), String(u)).rejects.toThrow(/INVALID_SITE/);
    await site("https://once.example"); await expect(site("https://once.example")).rejects.toThrow(/SITE_EXISTS/); await site("https://once.example", me(), other);
  });
  it("repeats by itself, and tells whoever asked only about urgent news", async () => {
    const s = await site(), run = () => one("select run_site_checks()"), due = () => sql("update sites set next_check_at=now() where id=$1", [s]), told = () => sql("select data from notifications where user_id=$1 and event='site_problems' order by id", [me()]); await expect(call(me(), "repeat_site_check($1,'hour')", [s])).rejects.toThrow(/INVALID_SITE/); await call(me(), "repeat_site_check($1,'week')", [s]); expect(await run()).toBe(0);
    await due(); await check(s); expect(await run()).toBe(0); await finish(["slow"]); expect(await told()).toEqual([]); expect(await run()).toBe(1); expect(await run()).toBe(0); expect(await one("select next_check_at > now() + interval '6 days' from sites where id=$1", [s])).toBe(true); await finish(["slow"]); expect(await told()).toEqual([]);
    await due(); await run(); await finish(["slow", "broken_links"]); expect(await told()).toMatchObject([{ data: { site: s, count: 1 } }]); expect(await one("select count(*) from email_outbox where template='site_problems' and recipient=$1", [c.owner.email])).toBe(1); await call(me(), "hide_site_issue($1,'no_title',true)", [s]); await due(); await run(); await finish(["no_title"]); expect(await told()).toHaveLength(1);
    await due(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.seo',false,'test')", [c.tenant]); expect(await run()).toBe(0); await sql("delete from entitlement_overrides where tenant_id=$1 and feature_key='module.seo'", [c.tenant]); await call(me(), "repeat_site_check($1,null)", [s]); expect(await run()).toBe(0);
    const viewer = await addMember(c.tenant, me(), "sales_executive"); await expect(call(viewer.id, "repeat_site_check($1,'week')", [s])).rejects.toThrow(/FORBIDDEN|NOT_FOUND|no_permission/);
  });
  it("runs once at a time, stores the result, and keeps what people decided for the next check", async () => {
    const s = await site(); await call(me(), "save_site_topics($1,$2)", [s, [" cakes ", "", "cakes", "bread"]]); expect(await one("select topics from sites where id=$1", [s])).toEqual(["cakes", "bread"]);
    const k = await check(s); await expect(check(s)).rejects.toThrow(/SITE_BUSY/); const j = await finish(["slow", "broken_links"]); expect(j.input).toMatchObject({ topics: ["cakes", "bread"], pages: 100 });
    expect(await as(me(), (q) => q("select status, pages, known, answers from site_checks where id=$1", [k]))).toMatchObject([{ status: "done", pages: 1, known: 3, answers: [{ topic: "cakes" }] }]); expect(await as(me(), (q) => q("select code from site_issues where check_id=$1 order by 1", [k]))).toEqual([{ code: "broken_links" }, { code: "slow" }]);
    await call(me(), "hide_site_issue($1,'slow',true)", [s]); const task = await call(me(), "make_site_task($1,'broken_links','Fix links','Details')", [s]); expect(await call(me(), "make_site_task($1,'broken_links','Fix links','Details')", [s])).toBe(task);
    expect((await sql("select brand_id, title from tasks where id=$1", [task]))[0]).toEqual({ brand_id: brand, title: "Fix links" }); await call(me(), "set_task_status($1,'done')", [task]); expect(await call(me(), "make_site_task($1,'broken_links','Fix links','Details')", [s])).not.toBe(task);
    await check(s); await finish(["slow"]); expect(await one("select hidden from site_issue_marks where site_id=$1 and code='slow'", [s])).toBe(true);
  });
  it("a late, repeated or cancelled result changes nothing", async () => {
    const s = await site(), k = await check(s), j = (await claim())!; expect(await one("select complete_site_check($1,gen_random_uuid(),$2)", [j.id, result([])])).toBe(false);
    await call(me(), "cancel_site_check($1)", [k]); expect(await one("select complete_site_check($1,$2,$3)", [j.id, j.token, result([])])).toBe(false); expect(await one("select status from site_checks where id=$1", [k])).toBe("cancelled"); await expect(call(me(), "cancel_site_check($1)", [k])).rejects.toThrow(/NOT_CANCELLABLE/);
    await check(s); const again = (await claim())!; await call(me(), "delete_site($1)", [s]); expect(await one("select complete_site_check($1,$2,$3)", [again.id, again.token, result([])])).toBe(false); expect(await one("select count(*) from site_checks where site_id=$1", [s])).toBe(0);
  });
  it("tells the owner why it failed", async () => {
    const s = await site(), k = await check(s), j = (await claim())!; await one("select fail_ai_job($1,$2,'site_refused',false)", [j.id, j.token]); expect((await sql("select status, failure from site_checks where id=$1", [k]))[0]).toEqual({ status: "failed", failure: "site_refused" }); await check(s);
  });
  it("is limited for each day, also when a website is removed and added again", async () => {
    for (let i = 0; i < 10; i++) { const s = await site(); await check(s); await finish([]); await call(me(), "delete_site($1)", [s]); }
    await expect(check(await site())).rejects.toThrow(/SITE_CHECKS_TODAY/);
  });
  it("keeps ten checks", async () => {
    const s = await site(); for (let i = 0; i < 12; i++) { await check(s); await finish([]); await sql("update ai_jobs set created_at = now() - interval '2 days' where kind='site.check'"); } expect(await one("select count(*) from site_checks where site_id=$1", [s])).toBe(10);
  });
  it("never holds up posters and captions: one check for each running worker", async () => {
    await check(await site()); await check(await site()); expect((await claim())!.kind).toBe("site.check"); expect(await claim()).toBeNull();
    await as(me(), (q) => q("select request_poster($1,$2,null,'P','{\"message\":\"A poster\"}','instagram_square','ws-poster-1')", [c.tenant, brand])); expect((await claim())!.kind).toBe("poster.generate");
    await sql("insert into ai_workers (name) values ('a'), ('b')"); expect((await claim())!.kind).toBe("site.check");
  });
  it("needs the role, the brand and the plan", async () => {
    const viewer = await addMember(c.tenant, me(), "viewer"), seo = await addMember(c.tenant, me(), "seo_specialist", [other]), sales = await addMember(c.tenant, me(), "sales_executive"); const s = await site(); await check(s); await finish(["slow"]);
    const sees = async (u: string) => Promise.all(["sites", "site_checks", "site_pages", "site_issues"].map(async (t) => (await as(u, (q) => q(`select 1 from ${t} where tenant_id=$1`, [c.tenant]))).length > 0));
    expect(await sees(viewer.id)).toEqual([true, true, true, true]); expect(await sees(sales.id)).toEqual([false, false, false, false]); await expect(check(s, viewer.id)).rejects.toThrow(/FORBIDDEN/);
    expect(await as(seo.id, (q) => q("select 1 from sites where id=$1", [s]))).toEqual([]); await expect(check(s, seo.id)).rejects.toThrow(/NOT_FOUND/); await expect(site(undefined, seo.id)).rejects.toThrow(/FORBIDDEN/); await check(await site(undefined, seo.id, other), seo.id);
    const small = await company("starter"), b = await addBrand(small.owner.id, small.tenant); await expect(as(small.owner.id, (q) => q("select add_site($1,$2,'https://a.example',true)", [small.tenant, b]))).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("calendar", () => {
  const save = (user: string, o: { id?: string; brand?: string | null; title?: string; from?: string; to?: string | null } = {}) => call(user, "save_calendar_entry($1,$2,$3,'campaign',$4,'',$5,$6)", [c.tenant, o.id ?? null, o.brand === undefined ? brand : o.brand, o.title ?? "Diwali offer", o.from ?? "2027-01-10", o.to === undefined ? "2027-01-20" : o.to]);
  it("keeps entries, and refuses impossible ones", async () => {
    const e = await save(me()); await save(me(), { id: e, title: "Pongal offer", to: null, brand: null }); expect((await sql("select title, from_day = to_day one_day, brand_id from calendar_entries where id=$1", [e]))[0]).toEqual({ title: "Pongal offer", one_day: true, brand_id: null });
    await expect(save(me(), { title: "  " })).rejects.toThrow(/ENTRY_TITLE_REQUIRED/); for (const o of [{ to: "2027-01-09" }, { to: "2028-06-01" }, { from: "1999-01-01", to: null }]) await expect(save(me(), o)).rejects.toThrow(/INVALID_ENTRY_DAYS/);
    await call(me(), "delete_calendar_entry($1)", [e]); expect(await one("select count(*) from calendar_entries where id=$1", [e])).toBe(0);
  });
  it("shows each person their brands and the whole company's entries. Changing them needs a role", async () => {
    const mine = await save(me(), { brand: other }), theirs = await save(me()), all = await save(me(), { brand: null }); const u = await addMember(c.tenant, me(), "team_leader", [other]), v = await addMember(c.tenant, me(), "viewer");
    const ids = (await as(u.id, (q) => q("select id from calendar_entries where tenant_id=$1", [c.tenant]))).map((r) => r.id); expect(ids.sort()).toEqual([mine, all].sort());
    await save(u.id, { id: mine, brand: other }); await expect(save(u.id, { id: theirs, brand: other })).rejects.toThrow(/NOT_FOUND/); await expect(save(u.id, { id: mine, brand })).rejects.toThrow(/FORBIDDEN/); await expect(call(u.id, "delete_calendar_entry($1)", [theirs])).rejects.toThrow(/NOT_FOUND/); await expect(save(v.id)).rejects.toThrow(/FORBIDDEN/);
  });
});

it("the brand guide reaches the writer", async () => {
  await as(me(), (q) => q("update brands set sells='Cakes', words_to_avoid='cheap' where id=$1", [brand])); await as(me(), (q) => q("select request_poster($1,$2,null,'P','{\"message\":\"A poster\"}','instagram_square','ws-poster-2')", [c.tenant, brand]));
  expect((await claim())!.brand).toMatchObject({ guide: { sells: "Cakes", words_to_avoid: "cheap", audience: "", rules: "" } });
});

describe("strategies", () => {
  type O = { id?: string; version?: number; brand?: string | null; name?: string; goal?: string; from?: string; to?: string; budget?: number | null; leads?: number | null; channels?: unknown };
  const save = (user: string, o: O = {}) => call(user, "save_strategy($1,$2,$3,$4,$5,$6,$7,$8,'Families','Fresh daily','',$9,$10,null,$11)", [c.tenant, o.id ?? null, o.version ?? null, o.brand === undefined ? brand : o.brand, o.name ?? "Festival season", o.goal ?? "leads", o.from ?? "2027-01-01", o.to ?? "2027-03-31", o.budget === undefined ? 5_000_000 : o.budget, o.leads === undefined ? 200 : o.leads, JSON.stringify(o.channels ?? [{ channel: "meta_ads", share: 60, plan: "Two offers" }, { channel: "social", share: "40" }])]);
  const row = async (id: string) => (await sql("select name, status, version, channels, budget_minor::int budget from strategies where id=$1", [id]))[0];
  it("keeps the plan, counts versions, and refuses a stale edit", async () => {
    const s = await save(me()); expect(await row(s)).toEqual({ name: "Festival season", status: "draft", version: 1, budget: 5_000_000, channels: [{ channel: "meta_ads", share: 60, plan: "Two offers" }, { channel: "social", share: 40, plan: "" }] });
    await save(me(), { id: s, version: 1, name: "Pongal", budget: null, channels: [] }); expect(await row(s)).toMatchObject({ name: "Pongal", version: 2, budget: null, channels: [] }); await expect(save(me(), { id: s, version: 1 })).rejects.toThrow(/EDIT_CONFLICT/); await expect(save(me(), { id: s })).rejects.toThrow(/EDIT_CONFLICT/);
    await call(me(), "set_strategy_status($1,'active')", [s]); expect((await row(s))!.status).toBe("active"); await expect(call(me(), "set_strategy_status($1,'x')", [s])).rejects.toThrow(/INVALID_STRATEGY/); await call(me(), "delete_strategy($1)", [s]); expect(await row(s)).toBeUndefined();
  });
  it("refuses impossible plans", async () => {
    for (const o of [{ name: " " }, { goal: "fame" }]) await expect(save(me(), o)).rejects.toThrow(/INVALID_STRATEGY/); for (const o of [{ to: "2026-12-31" }, { to: "2028-02-01" }, { from: "1999-01-01", to: "1999-01-02" }]) await expect(save(me(), o)).rejects.toThrow(/INVALID_STRATEGY_DAYS/);
    for (const o of [{ budget: -1 }, { leads: 0 }]) await expect(save(me(), o)).rejects.toThrow(/INVALID_STRATEGY_TARGET/); await expect(save(me(), { channels: [{ channel: "social", share: 60 }, { channel: "email", share: 41 }] })).rejects.toThrow(/STRATEGY_OVER_BUDGET/);
    for (const channels of [{}, [1], [{ channel: "tv", share: 1 }], [{ channel: "social", share: -1 }], [{ channel: "social", share: 1.5 }], [{ channel: "social" }], [{ channel: "social", share: 1 }, { channel: "social", share: 1 }]]) await expect(save(me(), { channels }), JSON.stringify(channels)).rejects.toThrow(/INVALID_STRATEGY_CHANNELS/); await expect(save(me(), { brand: null })).rejects.toThrow(/NOT_FOUND/);
  });
  it("follows roles and brands", async () => {
    const mine = await save(me(), { brand: other }), theirs = await save(me()); const lead = await addMember(c.tenant, me(), "team_leader", [other]), viewer = await addMember(c.tenant, me(), "viewer");
    expect((await as(lead.id, (q) => q("select id from strategies where tenant_id=$1", [c.tenant]))).map((r) => r.id)).toEqual([mine]); await save(lead.id, { id: mine, version: 1, brand: other }); await expect(save(lead.id, { id: mine, version: 2, brand })).rejects.toThrow(/FORBIDDEN/);
    await expect(call(lead.id, "delete_strategy($1)", [theirs])).rejects.toThrow(/NOT_FOUND/); await expect(save(viewer.id)).rejects.toThrow(/FORBIDDEN/); await expect(call(viewer.id, "set_strategy_status($1,'active')", [theirs])).rejects.toThrow(/FORBIDDEN|NOT_FOUND/);
  });
});
