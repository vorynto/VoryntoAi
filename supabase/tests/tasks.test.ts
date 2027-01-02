import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql, staff } from "./helpers";
afterAll(() => pool.end());
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
async function team() { const c = await company("growth"); const user = c.owner.id, brand = await addBrand(user, c.tenant), other = await addBrand(user, c.tenant); return { ...c, user, brand, other, writer: await addMember(c.tenant, user, "content_writer", [brand]), viewer: await addMember(c.tenant, user, "viewer", [brand]) }; }
type T = Awaited<ReturnType<typeof team>>;
type O = { id?: string; version?: number; brand?: string | null; title?: string; due?: string | null; repeats?: string; to?: string | null; lead?: string | null };
const save = (s: T, by: string, o: O = {}) => call(by, "save_task($1,$2,$3,$4,$5,'','normal',$6,$7,$8,$9)", [s.tenant, o.id ?? null, o.version ?? 1, o.brand === undefined ? s.brand : o.brand, o.title ?? "Call the printer", o.due ?? null, o.repeats ?? "none", o.to ?? null, o.lead ?? null]) as Promise<string>;
const today = () => one("select (now() at time zone 'Asia/Kolkata')::date::text"); const plus = (n: number) => one("select ((now() at time zone 'Asia/Kolkata')::date + $1::int)::text", [n]);
const seen = async (u: string, t: string) => (await as(u, (q) => q("select event, data, read_at from notifications where tenant_id=$1 order by id", [t])));

describe("tasks", () => {
  it("people see their brands’ tasks and anything given to them, and only editors change them", async () => {
    const s = await team(); const [here, there, whole] = [await save(s, s.user), await save(s, s.user, { brand: s.other }), await save(s, s.user, { brand: null })];
    const ids = async (u: string) => (await as(u, (q) => q("select id from tasks where tenant_id=$1", [s.tenant]))).map((r) => r.id).sort(); expect(await ids(s.user)).toEqual([here, there, whole].sort()); expect(await ids(s.writer.id)).toEqual([here, whole].sort());
    await expect(save(s, s.writer.id, { id: there })).rejects.toThrow(/NOT_FOUND/); await expect(save(s, s.writer.id, { brand: s.other })).rejects.toThrow(/FORBIDDEN/); await expect(save(s, s.viewer.id)).rejects.toThrow(/FORBIDDEN/); await expect(call(s.viewer.id, "set_task_status($1,'done')", [here])).rejects.toThrow(/FORBIDDEN/);
    const mine = await save(s, s.user, { to: s.viewer.id }); await call(s.viewer.id, "set_task_status($1,'doing')", [mine]); await call(s.viewer.id, "comment_on_task($1,'On it')", [mine]); await expect(save(s, s.viewer.id, { id: mine })).rejects.toThrow(/FORBIDDEN/); await expect(call(s.viewer.id, "delete_task($1)", [mine])).rejects.toThrow(/FORBIDDEN/);
    await expect(save(s, s.user, { brand: s.other, to: s.writer.id })).rejects.toThrow(/INVALID_TASK_ASSIGNEE/);
  });
  it("tells the right people, once, the ways they chose", async () => {
    const s = await team(); const t = await save(s, s.user, { to: s.writer.id }); expect(await seen(s.writer.id, s.tenant)).toMatchObject([{ event: "task_assigned", data: { task: t }, read_at: null }]); expect(await one("select count(*) from email_outbox where recipient=$1 and template='task_assigned'", [s.writer.email])).toBe(1);
    expect((await seen(s.user, s.tenant)).filter((n) => n.event.startsWith("task"))).toEqual([]); await call(s.writer.id, "comment_on_task($1,'Which size?')", [t]); await call(s.writer.id, "set_task_status($1,'done')", [t]); expect((await seen(s.user, s.tenant)).map((n) => n.event).slice(-2)).toEqual(["task_comment", "task_done"]);
    await call(s.writer.id, "save_notification_settings($1,$2)", [s.tenant, JSON.stringify([{ kind: "task", in_app: true, email: false }])]); await save(s, s.user, { to: s.writer.id }); expect(await seen(s.writer.id, s.tenant)).toHaveLength(2); expect(await one("select count(*) from email_outbox where recipient=$1 and template='task_assigned'", [s.writer.email])).toBe(1);
    await call(s.writer.id, "mark_notifications_read($1,null)", [s.tenant]); expect((await seen(s.writer.id, s.tenant)).every((n) => n.read_at)).toBe(true); expect((await sql("select 1 from notifications where user_id=$1 and read_at is not null", [s.user]))).toEqual([]);
    await expect(call(s.writer.id, "save_notification_settings($1,$2)", [s.tenant, JSON.stringify([{ kind: "billing", in_app: false, email: false }])])).rejects.toThrow(/check constraint/);
    await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [s.tenant, s.writer.id]); expect(await seen(s.writer.id, s.tenant)).toEqual([]);
    const support = await staff("support_executive"); await call(support.id, "admin_grant_support_access($1,'Ticket 4321 help')", [s.tenant]); expect(await as(support.id, (q) => q("select id from tasks where tenant_id=$1", [s.tenant]))).not.toEqual([]); expect(await seen(support.id, s.tenant)).toEqual([]);
  });
  it("a repeating task makes exactly one next task, never in the past", async () => {
    const s = await team(); await expect(save(s, s.user, { repeats: "weekly" })).rejects.toThrow(/TASK_DUE_REQUIRED/); const t = await save(s, s.user, { due: await plus(-10), repeats: "weekly", to: s.writer.id }); await call(s.user, "set_task_status($1,'done')", [t]);
    const next = await sql("select id, due_day::text d, repeats, assigned_to from tasks where tenant_id=$1 and status='todo'", [s.tenant]); expect(next).toMatchObject([{ d: await plus(4), repeats: "weekly", assigned_to: s.writer.id }]);
    await call(s.user, "set_task_status($1,'todo')", [t]); await call(s.user, "set_task_status($1,'done')", [t]); expect(await one("select count(*) from tasks where tenant_id=$1", [s.tenant])).toBe(2);
  });
  it("steps are added and ticked by whoever does the work, and a repeating task starts them afresh", async () => {
    const s = await team(); const t = await save(s, s.user, { due: await today(), repeats: "weekly", to: s.viewer.id }); const steps = (id: string) => sql("select id, title, done from task_steps where task_id=$1 order by created_at", [id]);
    await call(s.viewer.id, "add_task_steps($1,$2)", [t, ["Print", "  ", " Fold "]]); const [a, b] = await steps(t); expect([a!.title, b!.title]).toEqual(["Print", "Fold"]); await call(s.viewer.id, "set_task_step($1,true)", [a!.id]); await call(s.user, "add_task_steps($1,'{Post}')", [t]); await call(s.user, "delete_task_step($1)", [b!.id]); expect(await steps(t)).toMatchObject([{ title: "Print", done: true }, { title: "Post", done: false }]);
    await expect(call(s.user, "add_task_steps($1,'{\" \"}')", [t])).rejects.toThrow(/TASK_STEP_EMPTY/); await expect(call(s.user, "add_task_steps($1,$2)", [t, Array.from({ length: 49 }, () => "x")])).rejects.toThrow(/TOO_MANY_STEPS/); const hidden = await save(s, s.user, { brand: s.other }); await call(s.user, "add_task_steps($1,'{Secret}')", [hidden]); expect(await as(s.writer.id, (q) => q("select id from task_steps where task_id=$1", [hidden]))).toEqual([]);
    await call(s.user, "set_task_status($1,'done')", [t]); const next = await one("select id from tasks where tenant_id=$1 and status='todo' and brand_id=$2", [s.tenant, s.brand]); expect((await steps(next)).map((x) => [x.title, x.done])).toEqual([["Print", false], ["Post", false]]);
  });
  it("two editors can’t overwrite each other, and bad input is refused", async () => {
    const s = await team(); const t = await save(s, s.user); await save(s, s.user, { id: t, title: "New name" }); await expect(save(s, s.writer.id, { id: t, title: "Old copy" })).rejects.toThrow(/EDIT_CONFLICT/);
    await expect(save(s, s.user, { title: "  " })).rejects.toThrow(/TASK_TITLE_REQUIRED/); await expect(save(s, s.user, { due: "1990-01-01" })).rejects.toThrow(/INVALID_TASK_DUE/); await expect(call(s.user, "comment_on_task($1,' ')", [t])).rejects.toThrow(/COMMENT_REQUIRED/);
    await sql("update subscriptions set status='expired' where tenant_id=$1", [s.tenant]); await expect(save(s, s.user)).rejects.toThrow(/FEATURE_LOCKED/); expect(await as(s.user, (q) => q("select id from tasks where id=$1", [t]))).toHaveLength(1);
  });
  it("a lead’s task follows the lead’s brand and survives the lead, whose alerts go", async () => {
    const s = await team(); const sales = await addMember(s.tenant, s.user, "sales_executive", [s.brand]); const { id: l } = await call(s.user, "create_lead($1,$2,'{\"name\":\"Priya\",\"phone\":\"9840011111\"}','phone','unknown','',$3)", [s.tenant, s.brand, sales.id]); expect((await seen(sales.id, s.tenant))[0]).toMatchObject({ event: "lead_new", data: { name: "Priya" } });
    const t = await save(s, s.user, { brand: s.other, lead: l }); expect(await one("select brand_id from tasks where id=$1", [t])).toBe(s.brand); await call(s.user, "delete_lead($1)", [l]); expect(await sql("select lead_id from tasks where id=$1", [t])).toEqual([{ lead_id: null }]); expect(await seen(sales.id, s.tenant)).toEqual([]);
  });
  it("a lead nobody owns stays out of reach of someone limited to their own", async () => {
    const s = await team(); const sales = await addMember(s.tenant, s.user, "sales_executive", [s.brand]); const { id: l } = await call(s.user, "create_lead($1,$2,'{\"name\":\"Priya\",\"phone\":\"9840011111\"}','phone','unknown','',null)", [s.tenant, s.brand]); await call(s.user, "assign_lead($1,null)", [l]);
    await expect(call(sales.id, "assign_lead($1,$2)", [l, sales.id])).rejects.toThrow(/NOT_FOUND/); await expect(call(sales.id, "log_lead_activity($1,'note','x',false)", [l])).rejects.toThrow(/NOT_FOUND/); await call(s.user, "assign_lead($1,$2)", [l, sales.id]); await call(sales.id, "log_lead_activity($1,'note','x',false)", [l]);
  });
  it("reminds once on the day, and forgets old notifications", async () => {
    const s = await team(); const t = await save(s, s.user, { due: await today(), to: s.writer.id }); await save(s, s.user, { due: await plus(1), to: s.writer.id }); await sql("insert into notifications (tenant_id,user_id,kind,event,dedupe_key,created_at) values ($1,$2,'task','task_due','old',now()-interval '91 days')", [s.tenant, s.user]);
    await sql("select run_task_reminders()"); await sql("select run_task_reminders()"); const due = (await seen(s.writer.id, s.tenant)).filter((n) => n.event === "task_due"); const morning = await one("select (now() at time zone 'Asia/Kolkata')::time >= '08:00'"); expect(due).toHaveLength(morning ? 1 : 0); if (morning) expect(due[0]!.data.task).toBe(t);
    expect(await one("select count(*) from notifications where dedupe_key='old' and user_id=$1", [s.user])).toBe(0);
  });
});
it("approvals reach the people who decide, and the answer reaches whoever asked", async () => {
  const s = await team(); const designer = await addMember(s.tenant, s.user, "graphic_designer", [s.brand]), lead = await addMember(s.tenant, s.user, "team_leader", [s.brand]), elsewhere = await addMember(s.tenant, s.user, "team_leader", [s.other]);
  const a = await one("insert into approvals (tenant_id,brand_id,entity_type,entity_id,version_id,title,requested_by) values ($1,$2,'design',gen_random_uuid(),gen_random_uuid(),'Diwali poster',$3) returning id", [s.tenant, s.brand, designer.id]);
  const has = async (u: string, e: string) => (await seen(u, s.tenant)).filter((n) => n.event === e).length; expect([await has(s.user, "approval_requested"), await has(lead.id, "approval_requested"), await has(elsewhere.id, "approval_requested"), await has(designer.id, "approval_requested"), await has(s.viewer.id, "approval_requested")]).toEqual([1, 1, 0, 0, 0]);
  await call(lead.id, "decide_approval($1,false,'Logo is too small')", [a]); expect((await seen(designer.id, s.tenant)).at(-1)).toMatchObject({ event: "approval_decided", data: { approved: false, note: "Logo is too small" } });
});

describe("files and mentions", () => {
  const PDF = "application/pdf"; const file = async (by: string, task: string, name = "Plan.pdf", bytes = 1000, mime = PDF) => { const id = await one("select gen_random_uuid()") as string; await call(by, "add_task_file($1,$2,$3,$4,$5)", [id, task, name, mime, bytes]); return id; };
  it("whoever does the task can add files, others only see them, and the space is counted", async () => {
    const s = await team(); const t = await save(s, s.user, { to: s.viewer.id }), a = await file(s.viewer.id, t), b = await file(s.user, t, " ", 3 * 1048576); const used = () => one("select consumed from usage_counters where tenant_id=$1 and feature_key='storage_mb'", [s.tenant]); expect(await used()).toBe(4);
    expect((await as(s.writer.id, (q) => q("select name from task_files where task_id=$1 order by bytes", [t]))).map((r) => r.name)).toEqual(["Plan.pdf", "file"]); await expect(call(s.viewer.id, "delete_task_file($1)", [b])).rejects.toThrow(/FORBIDDEN/); expect(await call(s.viewer.id, "delete_task_file($1)", [a])).toBe(`${s.tenant}/${a}`); await call(s.writer.id, "delete_task_file($1)", [b]); expect(await used()).toBe(0);
    expect((await sql("select kind from task_activities where task_id=$1 order by id", [t])).map((r) => r.kind).slice(-4)).toEqual(["file", "file", "file_removed", "file_removed"]);
    const elsewhere = await save(s, s.user, { brand: s.other }); const hidden = await file(s.user, elsewhere); expect(await as(s.writer.id, (q) => q("select id from task_files where id=$1", [hidden]))).toEqual([]); await expect(file(s.writer.id, elsewhere)).rejects.toThrow(/NOT_FOUND/); await expect(call(s.writer.id, "delete_task_file($1)", [hidden])).rejects.toThrow(/NOT_FOUND/);
    const bare = await save(s, s.user); await expect(file(s.viewer.id, bare)).rejects.toThrow(/FORBIDDEN/); await expect(file(s.user, t, "x.exe", 10, "application/x-msdownload")).rejects.toThrow(/check constraint/); await expect(file(s.user, t, "x", 10485761)).rejects.toThrow(/check constraint/);
    await call(s.user, "delete_task($1)", [elsewhere]); expect(await one("select count(*) from task_files where id=$1", [hidden])).toBe(0); expect(await used()).toBe(0);
  });
  it("keeps to twenty files and the plan’s storage, and a failed upload leaves no trace", async () => {
    const s = await team(); const t = await save(s, s.user); for (let i = 0; i < 20; i++) await file(s.user, t); await expect(file(s.user, t)).rejects.toThrow(/TOO_MANY_TASK_FILES/); const u = await save(s, s.user), lost = await file(s.user, u); await expect(call(s.user, "forget_task_file($1)", [lost])).rejects.toThrow(/permission denied/); await sql("select forget_task_file($1)", [lost]); expect(await one("select count(*) from task_activities where task_id=$1 and kind='file'", [u])).toBe(0); expect(await one("select count(*) from task_files where task_id=$1", [u])).toBe(0);
    const boss = await staff(); await as(boss.id, (q) => q("select admin_set_override($1,'storage_mb',true,false,1,null,'Test limit')", [s.tenant])); await expect(file(s.user, u, "big.pdf", 2 * 1048576)).rejects.toThrow(/LIMIT_REACHED:storage_mb/); expect(await one("select count(*) from task_files where task_id=$1", [u])).toBe(0);
  });
  it("tells people who are mentioned, once, and never someone who can’t open the task", async () => {
    const s = await team(); const t = await save(s, s.user, { to: s.writer.id }), far = await addMember(s.tenant, s.user, "content_writer", [s.other]); const say = (by: string, who: (string | null)[], body = "@Test User look") => call(by, "comment_on_task($1,$2,$3)", [t, body, who]);
    expect((await as(s.user, (q) => q("select user_id from task_people($1)", [t]))).map((r) => r.user_id).sort()).toEqual([s.user, s.writer.id, s.viewer.id].sort()); expect(await as(far.id, (q) => q("select user_id from task_people($1)", [t]))).toEqual([]);
    await say(s.user, [s.viewer.id, s.viewer.id, s.writer.id, s.user, null]); const events = async (u: string) => (await seen(u, s.tenant)).map((n) => n.event); expect(await events(s.viewer.id)).toEqual(["task_mention"]); expect((await events(s.writer.id)).filter((e) => e !== "task_assigned")).toEqual(["task_mention"]); expect((await events(s.user)).filter((e) => e.startsWith("task"))).toEqual([]);
    expect((await sql("select payload from email_outbox where recipient=$1 and template='task_mention'", [s.viewer.email]))[0]!.payload).toMatchObject({ said: "@Test User look", task: t, by: "Test User" }); await expect(say(s.user, [far.id])).rejects.toThrow(/MENTION_CANNOT_SEE/); expect(await events(far.id)).toEqual([]);
    await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [s.tenant, s.viewer.id]); await expect(say(s.user, [s.viewer.id])).rejects.toThrow(/MENTION_CANNOT_SEE/); await call(s.writer.id, "comment_on_task($1,'No names')", [t]); expect((await events(s.user)).at(-1)).toBe("task_comment");
  });
});
