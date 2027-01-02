import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql, type Row } from "./helpers";
afterAll(() => pool.end());
beforeEach(() => sql("delete from push_devices"));
const at = (h: number) => new Date(`${new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)}T${String(h).padStart(2, "0")}:30:00+05:30`);
/** Signs someone in on a phone with the app. */
async function phone(user: string, o: { address?: string; aal?: string; session?: string } = {}) {
  const address = o.address ?? `fid-${randomUUID()}`, session = o.session ?? randomUUID(); if (!o.session) await sql("insert into auth.sessions (id, user_id, created_at, updated_at, aal) values ($1,$2,now(),now(),$3)", [session, user, o.aal ?? "aal1"]);
  const say = (q: string, p: unknown[]) => as(user, async (run) => { await run("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: "authenticated", session_id: session })]); return run(q, p); });
  await say("select register_device($1,'android')", [address]); return { address, session, say };
}
const tell = (tenant: string, user: string, key = randomUUID(), kind = "task") => sql("select app.notify($1,$2,$3,'task_due',$4,'{\"title\":\"Call\"}',null,null)", [tenant, user, kind, key]);
const claim = async () => (await one("select claim_pushes(500)")) as Row[];
const finish = (id: number, outcome: string, error: string | null = null) => sql("select finish_push($1,$2,$3)", [id, outcome, error]);
const state = async (id: number) => (await sql("select status, attempts, data, error from push_messages where id=$1", [id]))[0];

describe("alerts on phones", () => {
  it("reach each of a person's phones once, and nobody else's", async () => {
    const c = await company("growth"), other = await company("growth"), a = await phone(c.owner.id), b = await phone(c.owner.id); await phone(other.owner.id); const key = randomUUID();
    await tell(c.tenant, c.owner.id, key); await tell(c.tenant, c.owner.id, key); const due = await claim(); expect(due.map((d) => d.address).sort()).toEqual([a.address, b.address].sort());
    expect(due[0]).toMatchObject({ event: "task_due", data: { title: "Call" }, company: expect.any(String), slug: expect.any(String), notice: expect.any(Number) }); expect(await claim()).toEqual([]);
    await finish(due[0]!.id, "sent"); expect(await state(due[0]!.id)).toMatchObject({ status: "sent", data: {} }); await finish(due[1]!.id, "gone"); expect(await one("select count(*) from push_devices where user_id=$1", [c.owner.id])).toBe(1);
  });
  it("two senders never take the same one", async () => {
    const c = await company("growth"); await phone(c.owner.id); for (let i = 0; i < 12; i++) await tell(c.tenant, c.owner.id);
    const got = (await Promise.all([claim(), claim(), claim()])).flat().map((d) => d.id); expect(got.length).toBe(12); expect(new Set(got).size).toBe(12);
  });
  it("try again a few times, and then stop", async () => {
    const c = await company("growth"); await phone(c.owner.id); await tell(c.tenant, c.owner.id); const [d] = await claim(); await finish(d!.id, "later", "QUOTA_EXCEEDED"); expect(await claim()).toEqual([]);
    for (let i = 2; i <= 5; i++) { await sql("update push_messages set next_attempt_at=now() where id=$1", [d!.id]); expect((await claim()).length).toBe(1); await finish(d!.id, "later", "QUOTA_EXCEEDED"); } expect(await state(d!.id)).toMatchObject({ status: "failed", attempts: 5, error: "QUOTA_EXCEEDED", data: {} });
  });
  it("are dropped when they're half a day old", async () => { const c = await company("growth"); await phone(c.owner.id); await tell(c.tenant, c.owner.id); await sql("update push_messages set created_at=now()-interval '13 hours'"); expect(await claim()).toEqual([]); expect(await one("select status from push_messages where user_id=$1", [c.owner.id])).toBe("late"); });
  it("follow each person's choices, without changing the other ways they're told", async () => {
    const c = await company("growth"); await phone(c.owner.id); const choose = (push: boolean | undefined, in_app: boolean) => as(c.owner.id, (q) => q("select save_notification_settings($1,$2)", [c.tenant, JSON.stringify([{ kind: "task", in_app, email: true, push }])]));
    await choose(false, true); await tell(c.tenant, c.owner.id); expect(await claim()).toEqual([]); expect(await one("select count(*) from notifications where tenant_id=$1 and event='task_due'", [c.tenant])).toBe(1);
    await choose(true, false); const key = randomUUID(); await tell(c.tenant, c.owner.id, key); await tell(c.tenant, c.owner.id, key); const due = await claim(); expect(due.length).toBe(1); expect(due[0]!.notice).toBeNull();
  });
  it("stop when the person signs out, leaves the company, or hands the phone to someone else", async () => {
    const c = await company("growth"), { id } = await addMember(c.tenant, c.owner.id, "sales_executive");
    const gone = await phone(id); await tell(c.tenant, id); await sql("delete from auth.sessions where id=$1", [gone.session]); expect(await claim()).toEqual([]); expect(await one("select count(*) from push_devices where user_id=$1", [id])).toBe(0);
    const kept = await phone(id); await tell(c.tenant, id); await phone(c.owner.id, { address: kept.address }); expect(await claim()).toEqual([]); expect(await one("select user_id from push_devices where address=$1", [kept.address])).toBe(c.owner.id);
    await phone(id); await tell(c.tenant, id); await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [c.tenant, id]); expect(await claim()).toEqual([]);
  });
  it("wait for the second step where the company asks for it", async () => {
    const c = await company("growth"); await sql("update tenants set require_second_step=true where id=$1", [c.tenant]); await phone(c.owner.id); await tell(c.tenant, c.owner.id); expect(await claim()).toEqual([]);
    await phone(c.owner.id, { aal: "aal2" }); await tell(c.tenant, c.owner.id); expect((await claim()).length).toBe(1);
  });
  it("need a real sign-in, a sensible address, and keep at most ten phones each", async () => {
    const c = await company("growth"); await expect(as(c.owner.id, (q) => q("select register_device($1,'android')", ["fid-1234567890"]))).rejects.toThrow(/FORBIDDEN/); await expect(as(null, (q) => q("select register_device('fid-1234567890','android')"))).rejects.toThrow(/permission denied/);
    const p = await phone(c.owner.id); await expect(p.say("select register_device($1,'android')", ["x y"])).rejects.toThrow(/INVALID_DEVICE/); await expect(p.say("select register_device($1,'fridge')", [p.address])).rejects.toThrow(/INVALID_DEVICE/);
    for (let i = 0; i < 11; i++) await phone(c.owner.id, { session: p.session }); expect(await one("select count(*) from push_devices where user_id=$1", [c.owner.id])).toBe(10);
    for (const t of ["push_devices", "push_messages", "ad_looks"]) await expect(as(c.owner.id, (q) => q(`select * from ${t}`)), t).rejects.toThrow(/permission denied/);
    for (const f of ["claim_pushes(1)", "finish_push(1,'sent',null)", "run_ad_alerts()"]) await expect(as(c.owner.id, (q) => q(`select ${f}`)), f).rejects.toThrow(/permission denied/);
  });
});

describe("a running ad that needs someone", () => {
  async function ad(o: { spend?: number; results?: number; status?: string } = {}) {
    const c = await company("growth"), brand = await addBrand(c.owner.id, c.tenant), id = await one(`insert into ad_plans (tenant_id, brand_id, platform, name, goal, daily_budget_minor, target_cost_minor, from_day, to_day, content, status, live_at, idempotency_key)
      values ($1,$2,'google_ads','Coffee search','leads',50000,15000,current_date-20,current_date+9,'{}',$3,now()-interval '20 days',$4) returning id`, [c.tenant, brand, o.status ?? "live", randomUUID()]);
    await sql("insert into ad_spend (tenant_id, brand_id, source, from_day, to_day, amount_minor, impressions, clicks, results, plan_id) values ($1,$2,'google_ads',current_date-14,current_date-5,$3,1000,50,$4,$5)", [c.tenant, brand, o.spend ?? 450000, o.results ?? 0, id]); return { ...c, brand, id };
  }
  const notices = (tenant: string) => sql("select user_id, data from notifications where tenant_id=$1 and event='ad_attention' order by id", [tenant]); const run = (h: number) => one("select run_ad_alerts($1)", [at(h)]);
  it("is pointed out once, in the morning, to the people who look after ads", async () => {
    const c = await ad(); await addMember(c.tenant, c.owner.id, "sales_executive"); await run(8); expect(await notices(c.tenant)).toEqual([]);
    await run(9); expect(await notices(c.tenant)).toEqual([{ user_id: c.owner.id, data: { plan: c.id, name: "Coffee search", platform: "google_ads", why: "nothing" } }]);
    await run(10); await sql("update ad_looks set day=day-1"); await run(11); expect((await notices(c.tenant)).length).toBe(1); expect(await one("select count(*) from email_outbox where template='ad_attention' and payload->>'plan'=$1", [c.id])).toBe(1);
    expect(await one("select status from ad_plans where id=$1", [c.id])).toBe("live");
  });
  it("is left alone when it does well, isn't running, or the plan no longer includes ads", async () => {
    const good = await ad({ results: 30 }), ended = await ad({ status: "ended" }), lapsed = await ad(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.google_ads',false,'test')", [lapsed.tenant]);
    await run(9); for (const c of [good, ended, lapsed]) expect(await notices(c.tenant)).toEqual([]);
  });
});
