import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";

afterAll(async () => { await sql("delete from ai_workers where name='mail-test'"); await pool.end(); });
beforeEach(async () => { await sql("delete from ai_jobs"); await sql("delete from email_messages"); await sql("update emails set status='cancelled' where status in ('scheduled','sending','paused')"); await connect(true); });
const connect = (on: boolean) => sql(on ? "select ai_worker_heartbeat('mail-test','{email}')" : "delete from ai_workers where 'email' = any(configured_providers)");
const GOOD = { blocks: [{ type: "heading", text: "Hello" }, { type: "text", text: "Fresh beans are in, {name}." }, { type: "button", text: "See them", link: "https://kaveri.example/beans" }] };
type Desk = { user: string; tenant: string; brand: string };
const desk = async (sender = true): Promise<Desk> => { const c = await company("professional"), s = { tenant: c.tenant, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; if (sender) await act(s, "save_email_sender($1,$2,'Kaveri Coffee','hello@kaveri.example','12 Anna Salai, Chennai 600002')", [s.tenant, s.brand]); return s; };
const act = async (s: { user: string }, call: string, p: unknown[], user = s.user) => (await as(user, (q) => q(`select ${call} r`, p)))[0]!.r;
const add = (s: Desk, people: string[], o: { group?: string; note?: string; agreed?: boolean; brand?: string; user?: string } = {}) => act(s, "add_email_contacts($1,$2,$3,$4,'typed',$5,$6)", [s.tenant, o.brand ?? s.brand, JSON.stringify(people.map((email) => ({ email, name: "Priya Raman" }))), o.group ?? "", o.note ?? "Signed up at the counter", o.agreed ?? true], o.user);
const save = (s: Desk, o: { id?: string; rev?: string; content?: object; subject?: string; audience?: string; write?: boolean; brief?: object; user?: string; key?: string } = {}) => act(s, "save_email($1,$2,$3,$4,'January news',$5,'',$6,$7,$8,$9,$10)", [s.tenant, o.id ?? null, o.rev ?? null, s.brand, o.subject ?? "New beans", JSON.stringify(o.content ?? GOOD), o.audience ?? "", JSON.stringify(o.brief ?? {}), o.write ?? false, o.key ?? randomUUID()], o.user) as Promise<{ id: string; revision: string }>;
const mail = async (id: string) => (await sql("select * from emails where id=$1", [id]))[0]!;
const messages = (id: string) => sql("select * from email_messages where email_id=$1 order by recipient", [id]);
const decide = async (s: Desk, id: string, yes = true) => act(s, "decide_approval($1,$2,'Fix it')", [await one("select id from approvals where entity_id=$1 and status='pending'", [id]), yes]);
async function approved(s: Desk, o: Parameters<typeof save>[1] = {}) { const e = await save(s, o); await act(s, "request_email_approval($1,$2,'')", [e.id, e.revision]); await decide(s, e.id); return e; }
const schedule = (s: Desk, e: { id: string; revision: string }, at: string | null = null) => act(s, "schedule_email($1,$2,$3)", [e.id, e.revision, at]);
/** The first look starts an email whose time has come. Its messages are due a moment later. */
const claim = async () => { const now = (await one("select claim_email_message()")) as Row | null; if (now) return now; await sql("update email_messages set send_after = now() - interval '1 second' where status='queued'"); const m = (await one("select claim_email_message()")) as Row | null; await sql("update email_messages set send_after = now() + interval '1 hour' where status='queued'"); return m; };
const done = (m: Row, outcome = "sent", error: string | null = null) => one("select finish_email_message($1,$2,$3)", [m.id, outcome, error]);
const sends = async (s: Desk) => { const f = await feature(s.tenant, "email_sends"); return [f.consumed, f.reserved]; };
const status = (s: Desk, email: string) => one("select status from email_contacts where brand_id=$1 and email=$2", [s.brand, email]);

describe("who may be written to", () => {
  it("adds nobody without a stated consent, and says which addresses are wrong", async () => {
    const s = await desk(); await expect(add(s, ["a@x.in"], { agreed: false })).rejects.toThrow(/EMAIL_CONSENT_REQUIRED/); await expect(add(s, ["a@x.in"], { note: " " })).rejects.toThrow(/EMAIL_CONSENT_REQUIRED/);
    expect(await add(s, ["A@X.in", "nonsense", "a@x.in", "b@x.in"], { group: "VIP" })).toEqual({ added: 2, existing: 1, stopped: 0, skipped: [2] }); expect((await sql("select email, groups, consent_note, consent_by from email_contacts where brand_id=$1 order by 1", [s.brand]))[0]).toEqual({ email: "a@x.in", groups: ["VIP"], consent_note: "Signed up at the counter", consent_by: s.user });
    await add(s, ["a@x.in"], { group: "New" }); expect(await one("select groups from email_contacts where brand_id=$1 and email='a@x.in'", [s.brand])).toEqual(["VIP", "New"]);
  });
  it("never brings back someone who asked to stop, even after deleting them", async () => {
    const s = await desk(); await add(s, ["a@x.in"]); const id = await one("select id from email_contacts where brand_id=$1", [s.brand]); await act(s, "change_email_contact($1,'stop',null)", [id]); await act(s, "change_email_contact($1,'delete',null)", [id]);
    expect(await add(s, ["a@x.in"])).toMatchObject({ added: 0, stopped: 1 }); const other = await addBrand(s.user, s.tenant); expect(await add(s, ["a@x.in"], { brand: other })).toMatchObject({ added: 1 });
  });
  it("takes only leads who agreed, and a lead who declines stops getting emails", async () => {
    const s = await desk(); const lead = (email: string, consent: string) => act(s, "create_lead($1,$2,$3,'phone',$4,'',null)->>'id'", [s.tenant, s.brand, JSON.stringify({ name: "Meena", email }), consent]);
    const yes = await lead("yes@x.in", "granted"); await lead("maybe@x.in", "unknown"); await lead("no@x.in", "declined"); expect(await act(s, "add_leads_to_emails($1,$2,'Leads')", [s.tenant, s.brand])).toBe(1); expect(await act(s, "add_leads_to_emails($1,$2,'Leads')", [s.tenant, s.brand])).toBe(0);
    await sql("update leads set consent='declined' where id=$1", [yes]); expect(await status(s, "yes@x.in")).toBe("unsubscribed"); expect(await add(s, ["yes@x.in", "no@x.in"])).toMatchObject({ added: 0, stopped: 2 });
  });
  it("needs the right to manage emails, and to export leads", async () => {
    const s = await desk(), viewer = await addMember(s.tenant, s.user, "viewer"); await expect(add(s, ["a@x.in"], { user: viewer.id })).rejects.toThrow(/no_permission|FORBIDDEN/); await expect(save(s, { user: viewer.id })).rejects.toThrow(/no_permission|FORBIDDEN/);
    await add(s, ["a@x.in"]); expect(await as(viewer.id, (q) => q("select * from email_contacts"))).toEqual([]);
  });
});
describe("writing and approving", () => {
  it("refuses unsafe links and things that aren't there", async () => {
    const s = await desk(); for (const link of ["javascript:alert(1)", "http://a b.in", "//x.in"]) await expect(save(s, { content: { blocks: [{ type: "button", text: "x", link }] } })).rejects.toThrow(/INVALID_EMAIL_LINK/);
    for (const content of [{}, { blocks: [] }, { blocks: [{ type: "html", text: "x" }] }, { blocks: [{ type: "text", text: "x".repeat(4001) }] }, { blocks: [{ type: "image", image: "../x" }] }]) await expect(save(s, { content })).rejects.toThrow(/INVALID_CAMPAIGN/);
    await expect(save(s, { content: { blocks: [{ type: "image", image: randomUUID() }] } })).rejects.toThrow(/INVALID_ASSET/); await expect(save(s, { subject: "a\nBcc: all@x.in" })).rejects.toThrow(/INVALID_CAMPAIGN/);
  });
  it("can't go for approval half finished", async () => {
    const s = await desk(false); const ask = async (o: object) => { const e = await save(s, o); return act(s, "request_email_approval($1,$2,'')", [e.id, e.revision]); };
    await expect(ask({ subject: "" })).rejects.toThrow(/SUBJECT_EMPTY/); await expect(ask({ content: { blocks: [{ type: "heading", text: "Only this" }] } })).rejects.toThrow(/TEXT_EMPTY/); await expect(ask({ content: { blocks: [...GOOD.blocks, { type: "button", text: "Go" }] } })).rejects.toThrow(/BUTTON_EMPTY/); await expect(ask({})).rejects.toThrow(/SENDER_MISSING/);
  });
  it("what was approved is what goes out: any edit asks again, and an old tab can't overwrite", async () => {
    const s = await desk(); await add(s, ["a@x.in"]); const e = await approved(s); const next = await save(s, { id: e.id, rev: e.revision, subject: "Changed" }); expect((await mail(e.id)).status).toBe("draft"); await expect(schedule(s, next)).rejects.toThrow(/NOT_APPROVED/); await expect(save(s, { id: e.id, rev: e.revision })).rejects.toThrow(/EDIT_CONFLICT/);
    await act(s, "request_email_approval($1,$2,'')", [e.id, next.revision]); await decide(s, e.id, false); expect((await mail(e.id)).status).toBe("changes_requested"); await act(s, "request_email_approval($1,$2,'')", [e.id, next.revision]); await save(s, { id: e.id, rev: next.revision }); expect(await one("select count(*) from approvals where entity_id=$1 and status='pending'", [e.id])).toBe(0);
  });
  it("lets an approver read the email and decide without managing emails", async () => {
    const s = await desk(), lead = await addMember(s.tenant, s.user, "team_leader"); const may = (await as(lead.id, (q) => q("select app.can($1,'approvals.decide',$2) a, app.can($1,'email.manage',$2) m", [s.tenant, s.brand])))[0]!; expect(may).toEqual({ a: true, m: false });
    const e = await save(s); await act(s, "request_email_approval($1,$2,'')", [e.id, e.revision]); expect(await as(lead.id, (q) => q("select id from emails"))).toHaveLength(1); await act({ user: lead.id }, "decide_approval($1,true,'')", [(await as(lead.id, (q) => q("select id from approvals")))[0]!.id]); expect((await mail(e.id)).status).toBe("approved");
  });
  it("uses one credit for words a model wrote and none for the person's own", async () => {
    const s = await desk(), brief = { about: "Fresh beans from Coorg", language: "en" }; const credits = async () => (await feature(s.tenant, "ai_credits")).consumed; const job = async () => (await one("select claim_ai_job('test',60)")) as Row;
    const e = await save(s, { write: true, brief }); await expect(save(s, { id: e.id, rev: e.revision })).rejects.toThrow(/EMAIL_CLOSED/); let j = await job(); expect(j.kind).toBe("email.write");
    const words = { subject: "Coorg beans are here", preview: "", content: GOOD }; expect(await one("select complete_email_job($1,$2,$3,'local')", [j.id, j.token, words])).toBe(true); expect(await one("select complete_email_job($1,$2,$3,'local')", [j.id, j.token, words])).toBe(false); expect(await mail(e.id)).toMatchObject({ status: "draft", subject: "Coorg beans are here", made_with: "local" }); expect(await credits()).toBe(1);
    const own = await save(s, { write: true, brief }); j = await job(); await one("select complete_email_job($1,$2,$3,'rules')", [j.id, j.token, words]); expect(await mail(own.id)).toMatchObject({ status: "draft", subject: "New beans" }); const bad = await save(s, { write: true, brief }); j = await job(); await one("select fail_ai_job($1,$2,'internal',false)", [j.id, j.token]); expect(await mail(bad.id)).toMatchObject({ status: "draft", failure: "internal" }); expect(await credits()).toBe(1);
  });
});
describe("sending", () => {
  it("does nothing until an email service is connected", async () => {
    const s = await desk(); await add(s, ["a@x.in"]); const e = await approved(s); await connect(false); await expect(schedule(s, e)).rejects.toThrow(/EMAIL_NOT_CONNECTED/); await expect(act(s, "send_test_email($1,$2)", [e.id, e.revision])).rejects.toThrow(/EMAIL_NOT_CONNECTED/);
  });
  it("writes to each person in the group once, and counts only what was sent", async () => {
    const s = await desk(); await add(s, ["a@x.in", "b@x.in", "c@x.in"], { group: "VIP" }); await add(s, ["d@x.in"]); const e = await approved(s, { audience: "VIP" }); await schedule(s, e); const first = (await claim())!; expect(first).toMatchObject({ subject: "New beans", from_name: "Kaveri Coffee", address: "12 Anna Salai, Chennai 600002", test: false }); expect(await sends(s)).toEqual([0, 3]);
    // One says stop while sending is under way.
    const waiting = (await messages(e.id)).find((m) => m.status === "queued")!; await one("select set_email_choice($1,false)", [waiting.token]); await done(first); await done((await claim())!); expect(await claim()).toBeNull(); expect(await claim()).toBeNull();
    expect((await messages(e.id)).map((m) => m.status).sort()).toEqual(["sent", "sent", "skipped"]); expect((await mail(e.id)).status).toBe("sent"); expect(await sends(s)).toEqual([2, 0]); await expect(schedule(s, e)).rejects.toThrow(/NOT_APPROVED/);
  });
  it("two workers never take the same message, and one whose worker died isn't sent again", async () => {
    const s = await desk(); await add(s, Array.from({ length: 12 }, (_, i) => `p${i}@x.in`)); const e = await approved(s); await schedule(s, e); await claim(); await sql("update email_messages set send_after = now() where status='queued'");
    const ids = (await Promise.all(Array.from({ length: 11 }, () => one("select claim_email_message()") as Promise<Row>))).map((m) => m.id); expect(new Set(ids).size).toBe(11); await sql("update email_messages set send_after = now() - interval '6 minutes'"); expect(await claim()).toBeNull(); expect(await messages(e.id)).toSatisfy((l: Row[]) => l.every((m) => m.status === "failed" && m.error === "unsure")); await claim(); expect(await sends(s)).toEqual([12, 0]);
  });
  it("waits for its time, can be called off, paused and stopped", async () => {
    const s = await desk(); await add(s, ["a@x.in", "b@x.in"]); const e = await approved(s); await expect(schedule(s, e, "2020-01-01")).rejects.toThrow(/INVALID_POST_TIME/); await schedule(s, e, new Date(Date.now() + 3_600_000).toISOString()); expect(await claim()).toBeNull(); const control = (a: string) => act(s, "control_email($1,$2)", [e.id, a]); await control("pause"); expect((await mail(e.id)).status).toBe("approved");
    await schedule(s, e); await done((await claim())!); await control("pause"); expect(await claim()).toBeNull(); await control("resume"); const m = (await claim())!; await done(m, "retry", "421"); await control("cancel"); expect(await claim()).toBeNull(); expect((await mail(e.id)).status).toBe("cancelled"); expect(await sends(s)).toEqual([1, 0]); await expect(control("delete")).rejects.toThrow(/EMAIL_CLOSED/);
  });
  it("keeps to the plan's limit", async () => {
    const s = await desk(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'email_sends',true,1,'test')", [s.tenant]); await add(s, ["a@x.in"]); const e = await approved(s); await schedule(s, e, new Date(Date.now() + 3_600_000).toISOString()); await add(s, ["b@x.in"]);
    await sql("update emails set send_at=now() where id=$1", [e.id]); expect(await claim()).toBeNull(); expect(await mail(e.id)).toMatchObject({ status: "paused", failure: "LIMIT_REACHED:email_sends" }); expect(await messages(e.id)).toEqual([]); const two = await approved(s); await expect(schedule(s, two)).rejects.toThrow(/LIMIT_REACHED/);
  });
  it("stops writing to dead addresses, and stops altogether when there are many", async () => {
    const s = await desk(); await add(s, Array.from({ length: 30 }, (_, i) => `p${i}@x.in`)); const e = await approved(s); await schedule(s, e); for (let i = 0; i < 10; i++) { const m = (await claim())!; await done(m, "bounced", "550 RCPT TO"); expect(await status(s, m.to)).toBe("bounced"); }
    expect(await mail(e.id)).toMatchObject({ status: "paused", failure: "too_many_bounces" }); expect(await claim()).toBeNull(); expect(await add(s, ["p0@x.in"])).toMatchObject({ stopped: expect.any(Number) });
  });
  it("holds everything when the subscription stops", async () => {
    const s = await desk(); await add(s, ["a@x.in"]); const e = await approved(s); await schedule(s, e); await sql("update tenants set status='suspended' where id=$1", [s.tenant]); expect(await claim()).toBeNull(); expect(await mail(e.id)).toMatchObject({ status: "paused", failure: "subscription_inactive" });
  });
  it("sends a test only to the person asking, outside the count, and 20 a day", async () => {
    const s = await desk(), e = await save(s); await act(s, "send_test_email($1,$2)", [e.id, e.revision]); const m = (await claim())!; expect(m).toMatchObject({ test: true, to: await one("select lower(email) from profiles where id=$1", [s.user]) }); await one("select set_email_choice($1,false)", [m.token]); expect(await one("select count(*) from email_blocks where brand_id=$1", [s.brand])).toBe(0); expect(await sends(s)).toEqual([0, 0]);
    for (let i = 0; i < 19; i++) await act(s, "send_test_email($1,$2)", [e.id, e.revision]); await expect(act(s, "send_test_email($1,$2)", [e.id, e.revision])).rejects.toThrow(/TOO_MANY_TESTS/);
  });
});
describe("what a recipient can do", () => {
  it("stops, starts again, and only by their own choice", async () => {
    const s = await desk(); await add(s, ["asha@x.in"]); const e = await approved(s); await schedule(s, e); const m = (await claim())!; await done(m); expect(await one("select email_recipient($1)", [m.token])).toMatchObject({ email: "a•••@x.in", stopped: false }); await one("select set_email_choice($1,false)", [m.token]); await one("select set_email_choice($1,false)", [m.token]); expect(await status(s, "asha@x.in")).toBe("unsubscribed"); expect(await add(s, ["asha@x.in"])).toMatchObject({ stopped: 1 });
    await one("select set_email_choice($1,true)", [m.token]); expect(await status(s, "asha@x.in")).toBe("subscribed"); await act(s, "change_email_contact((select id from email_contacts where brand_id=$1),'stop',null)", [s.brand]); await one("select set_email_choice($1,true)", [m.token]); expect(await status(s, "asha@x.in")).toBe("unsubscribed"); expect(await one("select email_recipient($1)", [randomUUID()])).toBeNull();
  });
  it("opens only links saved in that email, and counts a person once", async () => {
    const s = await desk(); await add(s, ["a@x.in"]); const e = await approved(s); await schedule(s, e); const m = (await claim())!; await done(m); const go = (n: number) => one("select follow_email_link($1,$2)", [m.token, n]); expect(await go(2)).toBe("https://kaveri.example/beans"); await go(2); expect(await go(0)).toBeNull(); expect(await go(99)).toBeNull(); expect((await as(s.user, (q) => q("select * from email_totals($1,$2)", [s.tenant, [e.id]])))[0]).toMatchObject({ people: 1, sent: 1, clicked: 1, stopped: 0 });
    await expect(as(s.user, (q) => q("select token from email_messages"))).rejects.toThrow(/permission denied/);
  });
});
