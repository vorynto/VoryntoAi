import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";
afterAll(async () => { await sql("delete from ai_workers where name='mail-test'"); await pool.end(); });
beforeEach(async () => { await sql("delete from email_messages"); await sql("delete from webhook_deliveries"); await sql("update emails set status='cancelled' where status in ('scheduled','sending','paused')"); await connect(true); });
const connect = (on: boolean) => sql(on ? "select ai_worker_heartbeat('mail-test','{email}')" : "delete from ai_workers where 'email' = any(configured_providers)");
type Desk = { user: string; tenant: string; brand: string }; type Mail = { id: string; revision: string };
const act = async (user: string, call: string, p: unknown[]) => (await as(user, (q) => q(`select ${call} r`, p)))[0]!.r;
const desk = async (): Promise<Desk> => { const c = await company("professional"), s = { tenant: c.tenant, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; await act(s.user, "save_email_sender($1,$2,'Kaveri','hello@kaveri.example','12 Anna Salai, Chennai')", [s.tenant, s.brand]); return s; };
const content = JSON.stringify({ blocks: [{ type: "text", text: "Hello {name}, thank you for asking." }] }); const mail = async (id: string) => (await sql("select * from emails where id=$1", [id]))[0]!;
const write = (s: Desk, o: { id?: string; rev?: string; name?: string; brand?: string } = {}) => act(s.user, "save_email($1,$2,$3,$4,$5,'Thank you','',$6,'','{}',false,$7)", [s.tenant, o.id ?? null, o.rev ?? null, o.brand ?? s.brand, o.name ?? "Thanks", content, randomUUID()]) as Promise<Mail>;
const approve = async (s: Desk, id: string) => { await act(s.user, "request_email_approval($1,$2,'')", [id, (await mail(id)).revision]); await act(s.user, "decide_approval($1,true,'')", [await one("select id from approvals where entity_id=$1 and status='pending'", [id])]); };
const followUp = async (s: Desk, name = "Thanks") => { const e = await write(s, { name }); await act(s.user, "set_email_use($1,$2,true)", [e.id, e.revision]); await approve(s, e.id); return e.id; };
const build = (s: Desk, steps: object[], brand: string | null = s.brand) => act(s.user, "save_automation($1,null,0,'Series',$2,'lead_created','{}',$3)", [s.tenant, brand, JSON.stringify(steps)]) as Promise<string>;
const live = async (s: Desk, steps: object[]) => { const id = await build(s, steps); await act(s.user, "turn_on_automation($1,1)", [id]); return id; };
const lead = (s: Desk, email: string, consent = "granted") => act(s.user, "create_lead($1,$2,$3,'phone',$4,'',null)->>'id'", [s.tenant, s.brand, JSON.stringify({ name: "Meena", email, phone: email ? "" : "9840012345" }), consent]) as Promise<string>;
const log = async (id: string) => (await sql("select status, log from automation_runs where automation_id=$1 order by started_at desc", [id])).map((r) => [r.status, ...(r.log as Row[]).map((x) => x.why ?? x.result)]);
const claim = async () => (await one("select claim_email_message()")) as Row | null; const sent = async (s: Desk) => { const f = await feature(s.tenant, "email_sends"); return [f.consumed, f.reserved]; }; const email = (id: string) => ({ type: "email", email: id });

describe("follow-up emails", () => {
  it("sends a series to one lead, days apart, and counts each email when it has gone", async () => {
    const s = await desk(), a = await followUp(s), b = await followUp(s, "Still thinking?"); const rule = await live(s, [email(a), { type: "wait", minutes: 4320 }, { type: "only_if", field: "contacted", op: "no" }, email(b)]); await lead(s, "Meena@x.in");
    expect(await sent(s)).toEqual([0, 1]); const m = (await claim())!; expect(m).toMatchObject({ to: "meena@x.in", name: "Meena", email: a, test: false }); await one("select finish_email_message($1,'sent',null)", [m.id]); expect(await sent(s)).toEqual([1, 0]); expect(await claim()).toBeNull(); expect((await mail(a)).status).toBe("approved");
    await sql("update automation_runs set resume_at=now() where automation_id=$1", [rule]); await sql("select run_automations()"); expect((await claim())!.email).toBe(b); expect(await log(rule)).toEqual([["done", "ok", "wait", "ok", "ok"]]); expect(await one("select consent_source from email_contacts where tenant_id=$1", [s.tenant])).toBe("lead");
  });
  it("never writes to someone who didn't agree, has no address, asked to stop, or has had it", async () => {
    const s = await desk(), a = await followUp(s), rule = await live(s, [email(a)]); await lead(s, "no@x.in", "unknown"); await lead(s, ""); await lead(s, "yes@x.in"); const m = (await claim())!; await one("select finish_email_message($1,'sent',null)", [m.id]);
    await sql("delete from leads where tenant_id=$1 and email='yes@x.in'", [s.tenant]); await lead(s, "yes@x.in"); expect((await log(rule))[0]).toEqual(["done", "had_it"]); await one("select set_email_choice($1,false)", [m.token]); await sql("delete from leads where tenant_id=$1 and email='yes@x.in'", [s.tenant]); await lead(s, "yes@x.in");
    expect(await log(rule)).toEqual([["done", "asked_to_stop"], ["done", "no_email"], ["done", "no_consent"]]); expect(await one("select count(*) from email_messages where tenant_id=$1", [s.tenant])).toBe(1);
  });
  it("gives the email back when someone leaves between the step and the sending", async () => {
    const s = await desk(), a = await followUp(s); await live(s, [email(a)]); await lead(s, "a@x.in"); await act(s.user, "change_email_contact($1,'stop',null)", [await one("select id from email_contacts where tenant_id=$1", [s.tenant])]); expect(await claim()).toBeNull(); expect(await sent(s)).toEqual([0, 0]); expect(await one("select error from email_messages where tenant_id=$1", [s.tenant])).toBe("asked_to_stop");
    await lead(s, "b@x.in"); const m = (await claim())!; await one("select finish_email_message($1,'bounced','550')", [m.id]); expect(await sent(s)).toEqual([0, 0]); await lead(s, "c@x.in"); await sql("update email_messages set created_at=now()-interval '3 days' where recipient='c@x.in'"); expect(await claim()).toBeNull(); expect(await sent(s)).toEqual([0, 0]);
  });
  it("can't be turned on without approval, a sending service, or the right brand", async () => {
    const s = await desk(), a = await followUp(s), plain = await write(s); await expect(build(s, [email(plain.id)])).rejects.toThrow(/AUTOMATION_STEP:1:email/); const other = await addBrand(s.user, s.tenant); const wrong = await build(s, [email(a)], other); await expect(act(s.user, "turn_on_automation($1,1)", [wrong])).rejects.toThrow(/1:email_brand/);
    const ok = await build(s, [email(a)]); await connect(false); await expect(act(s.user, "turn_on_automation($1,1)", [ok])).rejects.toThrow(/EMAIL_NOT_CONNECTED/); await connect(true); await write(s, { id: a, rev: (await mail(a)).revision }); await expect(act(s.user, "turn_on_automation($1,1)", [ok])).rejects.toThrow(/1:email_ready/);
  });
  it("sends nothing that isn't approved, and says so", async () => {
    const s = await desk(), a = await followUp(s), rule = await live(s, [email(a), { type: "note", text: "never" }]); await write(s, { id: a, rev: (await mail(a)).revision }); await lead(s, "a@x.in"); expect(await log(rule)).toEqual([["failed", "EMAIL_STEP_NOT_READY"]]);
    await approve(s, a); await lead(s, "b@x.in"); await act(s.user, "control_email($1,'pause')", [a]); expect(await claim()).toBeNull(); await act(s.user, "control_email($1,'resume')", [a]); expect((await claim())!.to).toBe("b@x.in");
  });
  it("can't be sent to a group, removed while in use, or switched without new approval", async () => {
    const s = await desk(), a = await followUp(s), rev = (await mail(a)).revision; await expect(act(s.user, "schedule_email($1,$2,null)", [a, rev])).rejects.toThrow(/EMAIL_CLOSED/); const rule = await live(s, [email(a)]); for (const c of ["control_email($1,'delete')", "control_email($1,'cancel')"]) await expect(act(s.user, c, [a])).rejects.toThrow(/EMAIL_IN_USE/); await expect(act(s.user, "set_email_use($1,$2,false)", [a, rev])).rejects.toThrow(/EMAIL_IN_USE/);
    await act(s.user, "turn_off_automation($1)", [rule]); await act(s.user, "set_email_use($1,$2,false)", [a, rev]); expect(await mail(a)).toMatchObject({ status: "draft", follow_up: false });
  });
  it("keeps the email once someone has had it, so their unsubscribe link still works", async () => {
    const s = await desk(), a = await followUp(s), rule = await live(s, [email(a)]); await lead(s, "a@x.in"); await act(s.user, "turn_off_automation($1)", [rule]); await expect(act(s.user, "control_email($1,'delete')", [a])).rejects.toThrow(/EMAIL_CLOSED/); await act(s.user, "control_email($1,'cancel')", [a]); expect(await claim()).toBeNull(); expect(await sent(s)).toEqual([0, 0]);
  });
  it("stops at the plan's limit, and pauses when many addresses fail", async () => {
    const s = await desk(), a = await followUp(s), rule = await live(s, [email(a)]); await lead(s, "a@x.in"); const limit = (await feature(s.tenant, "email_sends")).limit_value; await sql("update usage_counters set consumed=$2 where tenant_id=$1 and feature_key='email_sends'", [s.tenant, limit]); await lead(s, "b@x.in"); expect((await log(rule))[0]).toEqual(["failed", "LIMIT_REACHED:email_sends"]);
    await sql("insert into email_messages (tenant_id, email_id, recipient, status) select $1,$2,'x'||n||'@x.in','bounced' from generate_series(1,10) n", [s.tenant, a]); const m = (await claim())!; await one("select finish_email_message($1,'failed','refused')", [m.id]); expect(await mail(a)).toMatchObject({ status: "paused", failure: "too_many_bounces" });
  });
});
describe("news that comes later", () => {
  const tell = (id: unknown, kind: string) => one("select email_feedback($1,$2)", [id, kind]);
  it("takes a dead address, or someone who pressed spam, off the list for good", async () => {
    const s = await desk(), a = await followUp(s), b = await followUp(s, "Second"); const rule = await live(s, [email(a), email(b)]); await lead(s, "a@x.in"); const m = (await claim())!; await one("select finish_email_message($1,'sent',null)", [m.id]); expect(await tell(m.id, "bounced")).toBe(true); expect(await tell(m.id, "bounced")).toBe(true);
    expect((await sql("select status, error from email_messages where id=$1", [m.id]))[0]).toEqual({ status: "bounced", error: "later" }); expect(await one("select status from email_contacts where tenant_id=$1", [s.tenant])).toBe("bounced"); expect(await claim()).toBeNull(); expect(await sent(s)).toEqual([1, 0]); await sql("delete from leads where tenant_id=$1", [s.tenant]); await lead(s, "a@x.in"); expect((await log(rule))[0]).toEqual(["done", "asked_to_stop", "asked_to_stop"]);
    await lead(s, "b@x.in"); const n = (await claim())!; expect(await tell(n.id, "complained")).toBe(true); await one("select finish_email_message($1,'sent',null)", [n.id]); expect((await sql("select status, complained_at is not null spam from email_messages where id=$1", [n.id]))[0]).toEqual({ status: "sent", spam: true }); expect(await one("select reason from email_blocks where tenant_id=$1 and email='b@x.in'", [s.tenant])).toBe("complained"); expect(await one("select status from email_contacts where tenant_id=$1 and email='b@x.in'", [s.tenant])).toBe("unsubscribed");
    expect(await tell(randomUUID(), "bounced")).toBe(false); await expect(tell(n.id, "delivered")).rejects.toThrow(/INVALID_FEEDBACK/); await expect(act(s.user, "email_feedback($1,'bounced')", [n.id])).rejects.toThrow(/permission denied/);
  });
  it("pauses an email when 3 in 1,000 or more call it spam", async () => {
    const s = await desk(), a = await followUp(s); await sql("insert into email_messages (tenant_id, email_id, recipient, status) select $1,$2,'x'||n||'@x.in','sent' from generate_series(1,999) n", [s.tenant, a]); const ids = (await sql("select id from email_messages where email_id=$1 limit 3", [a])).map((r) => r.id); await tell(ids[0], "complained"); await tell(ids[1], "complained"); expect((await mail(a)).status).toBe("approved"); await tell(ids[2], "complained"); expect(await mail(a)).toMatchObject({ status: "paused", failure: "too_many_complaints" });
  });
});
describe("other systems", () => {
  const hook = (s: Desk, url = "https://crm.example/in") => act(s.user, "save_webhook($1,null,'Our CRM',$2)", [s.tenant, url]) as Promise<string>; const take = async () => (await one("select claim_webhook()")) as Row | null; const finish = (id: unknown, code: number | null, error: string | null, retry = false) => one("select finish_webhook($1,$2,$3,$4)", [id, code, error, retry]);
  it("passes the lead's details on, read at the last moment", async () => {
    const s = await desk(), h = await hook(s), rule = await live(s, [{ type: "webhook", webhook: h }]); const id = await lead(s, "a@x.in"); await sql("update leads set city='Madurai' where id=$1", [id]); const d = (await take())!; expect(d).toMatchObject({ url: "https://crm.example/in", body: { id: d.id, event: "lead", automation: "Series", lead: { id, name: "Meena", email: "a@x.in", city: "Madurai", consent: "granted" } } }); expect(String(d.secret)).toMatch(/^[0-9a-f]{64}$/);
    expect(await take()).toBeNull(); await finish(d.id, 200, null); expect(await sql("select status, code from webhook_deliveries where tenant_id=$1", [s.tenant])).toEqual([{ status: "sent", code: 200 }]); expect(await log(rule)).toEqual([["done", "ok"]]); await lead(s, "b@x.in"); await sql("delete from leads where tenant_id=$1", [s.tenant]); expect(await take()).toBeNull();
  });
  it("tries six times in all, then tells whoever turned it on", async () => {
    const s = await desk(); await live(s, [{ type: "webhook", webhook: await hook(s) }]); await lead(s, "a@x.in"); let n = 0; for (let d = await take(); d; d = await take()) { n++; await finish(d.id, 500, "refused", true); await sql("update webhook_deliveries set send_after=now() where status='queued'"); } expect(n).toBe(6); expect(await one("select status from webhook_deliveries where tenant_id=$1", [s.tenant])).toBe("failed"); expect(await one("select count(*) from notifications where user_id=$1 and event='automation_failed'", [s.user])).toBe(1);
    await lead(s, "b@x.in"); await take(); await sql("update webhook_deliveries set send_after=now()-interval '6 minutes' where status='sending'"); expect((await take())!.body).toMatchObject({ lead: { email: "b@x.in" } });
  });
  it("needs a safe address and the right to take leads out, and its key stays hidden", async () => {
    const s = await desk(); for (const url of ["http://x.example/a", "javascript:x", "https://me:pw@x.example", "https://a b"]) await expect(hook(s, url)).rejects.toThrow(/INVALID_WEBHOOK/); const h = await hook(s); await expect(as(s.user, (q) => q("select secret from webhooks"))).rejects.toThrow(/permission denied/); expect(await act(s.user, "webhook_secret($1)", [h])).toMatch(/^[0-9a-f]{64}$/);
    const seller = await addMember(s.tenant, s.user, "sales_executive"); for (const c of ["webhook_secret($1)", "test_webhook($1)", "delete_webhook($1)"]) await expect(act(seller.id, c, [h])).rejects.toThrow(/FORBIDDEN|no_permission/); expect(await as(seller.id, (q) => q("select id from webhooks"))).toEqual([]);
    await act(s.user, "test_webhook($1)", [h]); expect((await take())!.body).toMatchObject({ event: "test" }); const rule = await live(s, [{ type: "webhook", webhook: h }]); await expect(act(s.user, "delete_webhook($1)", [h])).rejects.toThrow(/WEBHOOK_IN_USE/); await act(s.user, "turn_off_automation($1)", [rule]); await act(s.user, "delete_webhook($1)", [h]); await expect(act(s.user, "turn_on_automation($1,1)", [rule])).rejects.toThrow(/1:webhook/);
  });
});
