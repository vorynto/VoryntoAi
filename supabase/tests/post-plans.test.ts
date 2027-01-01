import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";

afterAll(() => pool.end());
beforeEach(async () => { await sql("delete from ai_jobs"); });
type Desk = { user: string; tenant: string; brand: string };
const desk = async (plan = "growth"): Promise<Desk> => { const c = await company(plan); return { tenant: c.tenant, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; };
const request = async (s: Desk, o: { user?: string; from?: number; to?: number; days?: string; channels?: string; key?: string; about?: string } = {}) => (await as(o.user ?? s.user, (q) => q(
  "select request_post_plan($1,$2,$3,(now() at time zone 'Asia/Kolkata')::date + $4::int,(now() at time zone 'Asia/Kolkata')::date + $5::int,$6,'10:00',$7,'en','{\"phone\":\"+91 98400 12345\"}',$8) id",
  [s.tenant, s.brand, o.about ?? "Our new filter coffee", o.from ?? 1, o.to ?? 14, o.days ?? "{1,2,3,4,5,6,7}", o.channels ?? "{facebook,x}", o.key ?? randomUUID()])))[0]!.id as string;
const claim = async () => (await one("select claim_ai_job('test', 60)")) as Row | null;
const plan = async (id: string) => (await sql("select * from post_plans where id=$1", [id]))[0]!;
const items = (id: string) => sql("select * from post_plan_items where plan_id=$1 order by position", [id]);
const credits = async (t: string) => { const f = await feature(t, "ai_credits"); return [f.consumed, f.reserved]; };
const idea = (n: number, o = {}) => ({ title: `Idea ${n}`, message: `Something about coffee ${n}`, objective: "product", offer: "", ...o });
const finish = (j: Row, posts: object[], made = "local") => one("select complete_post_plan_job($1,$2,$3,$4)", [j.id, j.token, JSON.stringify(posts), made]);
async function planned(s: Desk, posts: object[], made = "local") { const id = await request(s, { to: posts.length }); expect(await finish((await claim())!, posts, made)).toBe(true); return id; }
const approve = async (s: Desk, id: string, version?: number, user = s.user) => (await as(user, async (q) => q("select approve_post_plan($1,$2) r", [id, version ?? (await plan(id)).version])))[0]!.r;

describe("asking for a month", () => {
  it("has one place for each posting day, at the chosen time in India", async () => {
    const s = await desk(), id = await request(s, { from: 1, to: 14, days: "{1,4}" }); const list = await items(id); expect(list).toHaveLength(4);
    expect(await sql("select distinct extract(isodow from at at time zone 'Asia/Kolkata')::int d, to_char(at at time zone 'Asia/Kolkata','HH24:MI') t from post_plan_items where plan_id=$1 order by 1", [id])).toEqual([{ d: 1, t: "10:00" }, { d: 4, t: "10:00" }]);
    expect((await claim())!.input.days).toHaveLength(4);
  });
  it("refuses days it can't plan, and no more than 31 of them", async () => {
    const s = await desk(); expect(await items(await request(s, { from: 1, to: 31 }))).toHaveLength(31);
    await expect(request(s, { from: 1, to: 32 })).rejects.toThrow(/INVALID_PLAN_DAYS/); await expect(request(s, { from: -1, to: 5 })).rejects.toThrow(/INVALID_PLAN_DAYS/); await expect(request(s, { from: 5, to: 4 })).rejects.toThrow(/INVALID_PLAN_DAYS/);
    await expect(request(s, { days: "{}" })).rejects.toThrow(/NO_PLAN_DAYS/); await expect(request(s, { channels: "{}" })).rejects.toThrow(/CHANNEL_REQUIRED/); await expect(request(s, { channels: "{myspace}" })).rejects.toThrow(/INVALID_POST/); await expect(request(s, { about: "x" })).rejects.toThrow(/INVALID_POST_BRIEF/);
  });
  it("sends the planner titles and days from the calendar, never notes or meetings, and only this brand's", async () => {
    const s = await desk(), other = await addBrand(s.user, s.tenant, "Second"); const add = (brand: string | null, kind: string, title: string) => as(s.user, (q) => q("select save_calendar_entry($1,null,$2,$3,$4,'Secret note',current_date+3,null)", [s.tenant, brand, kind, title]));
    await add(null, "event", "Coffee fair"); await add(s.brand, "campaign", "Harvest sale"); await add(s.brand, "meeting", "Board meeting"); await add(other, "event", "Other brand's day");
    await request(s); const j = (await claim())!; expect(j.kind).toBe("post.plan"); expect((j.input.calendar as Row[]).map((e) => e.title).sort()).toEqual(["Coffee fair", "Harvest sale"]); expect(JSON.stringify(j)).not.toMatch(/Secret note|Board meeting/);
  });
  it("uses one credit when a model planned, none when rules did, and still plans with none left", async () => {
    const s = await desk(), key = randomUUID(); const id = await request(s, { to: 2, key }); expect(await request(s, { to: 2, key })).toBe(id); expect(await credits(s.tenant)).toEqual([0, 1]);
    const j = (await claim())!; await expect(finish(j, [idea(1)])).rejects.toThrow(/INVALID_PLAN/); expect(await finish(j, [idea(1), idea(2)])).toBe(true); expect(await finish(j, [idea(1), idea(2)])).toBe(false); expect(await credits(s.tenant)).toEqual([1, 0]); expect(await plan(id)).toMatchObject({ status: "ready", made_with: "local" });
    await planned(s, [idea(1)], "rules"); expect(await credits(s.tenant)).toEqual([1, 0]);
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'ai_credits',true,1,'test')", [s.tenant]); await sql("update ai_providers set is_enabled=true, model='m' where key='local'");
    try { await request(s); expect((await claim())!.providers).toEqual([]); } finally { await sql("update ai_providers set is_enabled=false where key='local'"); }
  });
  it("needs the right to edit posts, and a failed job costs nothing", async () => {
    const s = await desk(), viewer = await addMember(s.tenant, s.user, "viewer"); await expect(request(s, { user: viewer.id })).rejects.toThrow(/no_permission|FORBIDDEN/);
    const id = await request(s), j = (await claim())!; await one("select fail_ai_job($1,$2,'internal',false)", [j.id, j.token]); expect(await plan(id)).toMatchObject({ status: "failed" }); expect(await credits(s.tenant)).toEqual([0, 0]); await expect(approve(s, id)).rejects.toThrow(/COMMAND_CLOSED/);
    const stopped = await request(s); await as(s.user, (q) => q("select cancel_post_plan($1)", [stopped])); expect((await plan(stopped)).status).toBe("cancelled"); expect(await credits(s.tenant)).toEqual([0, 0]); expect(await claim()).toBeNull();
  });
});

describe("deciding", () => {
  it("makes a dated draft for each day with words, and leaves the rest waiting", async () => {
    const s = await desk(), id = await planned(s, [idea(1, { offer: "₹499" }), idea(2, { title: "", message: "" }), idea(3)]);
    expect(await approve(s, id)).toEqual({ started: 2, problems: 0 }); expect((await plan(id)).status).toBe("ready"); expect((await items(id)).map((i) => i.status)).toEqual(["done", "proposed", "done"]);
    const posts = await sql("select * from social_posts where tenant_id=$1 order by scheduled_at", [s.tenant]); expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({ status: "generating", title: "Idea 1", channels: ["facebook", "x"], brief: { message: "Something about coffee 1", offer: "₹499", phone: "+91 98400 12345", language: "en" } }); expect(posts[0]!.scheduled_at).toEqual((await items(id))[0]!.at);
    expect((await feature(s.tenant, "scheduled_posts")).consumed).toBe(2); expect(await credits(s.tenant)).toEqual([1, 2]);
    const j = (await claim())!; expect(j.kind).toBe("post.write"); await one("select complete_post_job($1,$2,'{\"facebook\":\"a\",\"x\":\"b\"}','local')", [j.id, j.token]); expect(await one("select status from social_posts where id=$1", [posts[0]!.id])).toBe("draft"); expect(await credits(s.tenant)).toEqual([2, 1]);
    // Pressing again makes nothing twice.
    await expect(approve(s, id)).rejects.toThrow(/INVALID_POST_BRIEF/); expect(await one("select count(*) from social_posts where tenant_id=$1", [s.tenant])).toBe(2);
  });
  it("stops at the plan's limit and says so on each day, and works again with room", async () => {
    const s = await desk(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'scheduled_posts',true,1,'test')", [s.tenant]);
    const id = await planned(s, [idea(1), idea(2)]); expect(await approve(s, id)).toEqual({ started: 1, problems: 1 }); expect((await items(id))[1]).toMatchObject({ status: "proposed", error: "LIMIT_REACHED:scheduled_posts" });
    expect(await one("select count(*) from social_posts where tenant_id=$1", [s.tenant])).toBe(1); expect(await one("select count(*) from ai_jobs where tenant_id=$1 and kind='post.write'", [s.tenant])).toBe(1);
    await sql("update entitlement_overrides set limit_value=5 where tenant_id=$1", [s.tenant]); expect(await approve(s, id)).toEqual({ started: 1, problems: 0 }); expect((await plan(id)).status).toBe("done");
  });
  it("writes from the plan's own words when credits have run out", async () => {
    const s = await desk(), id = await planned(s, [idea(1)]); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'ai_credits',true,0,'test')", [s.tenant]);
    await approve(s, id); const j = (await claim())!; expect(j.providers).toEqual([]); expect(await one("select complete_post_job($1,$2,'{\"facebook\":\"a\",\"x\":\"b\"}','rules')", [j.id, j.token])).toBe(true);
  });
  it("edits, skips and puts back, and refuses an old page", async () => {
    const s = await desk(), id = await planned(s, [idea(1), idea(2)]); const [a, b] = await items(id) as [Row, Row]; const save = (v: number, at = "now() + interval '2 days'", message = "Brand new words", user = s.user) => as(user, (q) => q(`select save_plan_post($1,$2,'New',$3,'offer','10% off',${at})`, [a.id, v, message]));
    await save(1); await expect(save(1)).rejects.toThrow(/EDIT_CONFLICT/); await expect(approve(s, id, 1)).rejects.toThrow(/EDIT_CONFLICT/); await expect(save(2, "now() - interval '1 day'")).rejects.toThrow(/INVALID_POST_TIME/); await expect(save(2, undefined, "x")).rejects.toThrow(/INVALID_POST_BRIEF/);
    const viewer = await addMember(s.tenant, s.user, "viewer"); await expect(save(2, undefined, undefined, viewer.id)).rejects.toThrow(/no_permission|FORBIDDEN/); expect(await as(viewer.id, (q) => q("select id from post_plan_items where plan_id=$1", [id]))).toHaveLength(2);
    const skip = (v: number, yes: boolean) => as(s.user, (q) => q("select skip_plan_post($1,$2,$3)", [b.id, v, yes])); await skip(2, true); await skip(3, false); await skip(4, true);
    expect(await approve(s, id)).toEqual({ started: 1, problems: 0 }); expect((await plan(id)).status).toBe("done"); expect(await sql("select title, brief->>'offer' o from social_posts where tenant_id=$1", [s.tenant])).toEqual([{ title: "New", o: "10% off" }]);
    await expect(as(s.user, (q) => q("select cancel_post_plan($1)", [id]))).rejects.toThrow(/NOT_CANCELLABLE/);
  });
  it("two approvals at once make one set of posts", async () => {
    const s = await desk(), id = await planned(s, [idea(1), idea(2)]); const r = await Promise.allSettled([approve(s, id, 1), approve(s, id, 1)]); expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1); expect(await one("select count(*) from social_posts where tenant_id=$1", [s.tenant])).toBe(2);
  });
});
