import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
async function setup() {
  const c = await company("growth"); const user = c.owner.id, brand = await addBrand(user, c.tenant), other = await addBrand(user, c.tenant); const sales = await addMember(c.tenant, user, "sales_executive", [brand]);
  const stages = Object.fromEntries((await sql("select id, name from lead_stages where tenant_id=$1 order by sort_order", [c.tenant])).map((s) => [s.name, s.id])) as Record<string, string>; const names = (await sql("select name from lead_stages where tenant_id=$1 and kind='open' order by sort_order", [c.tenant])).map((s) => s.name as string);
  return { ...c, user, brand, other, sales, stages, names };
}
type S = Awaited<ReturnType<typeof setup>>; type Step = Record<string, unknown>; let phone = 9_840_100_000;
const save = (s: S, steps: Step[], o: { trigger?: string; config?: object; brand?: string | null; id?: string; version?: number; by?: string } = {}) => call(o.by ?? s.user, "save_automation($1,$2,$3,'Rule',$4,$5,$6,$7)", [s.tenant, o.id ?? null, o.version ?? 1, o.brand ?? null, o.trigger ?? "lead_created", JSON.stringify(o.config ?? {}), JSON.stringify(steps)]) as Promise<string>;
const on = (s: S, id: string, version = 1) => call(s.user, "turn_on_automation($1,$2)", [id, version]);
const live = async (s: S, steps: Step[], o: Parameters<typeof save>[2] = {}) => { const id = await save(s, steps, o); await on(s, id); return id; };
const lead = (s: S, o: { brand?: string; source?: string; by?: string; to?: string | null } = {}) => call(o.by ?? s.user, "create_lead($1,$2,$3,$4,'unknown','',$5)", [s.tenant, o.brand ?? s.brand, JSON.stringify({ name: "Priya", phone: String(phone++) }), o.source ?? "phone", o.to ?? null]).then((r) => (r as { id: string }).id);
const runs = (id: string) => sql("select status, step, lead_id, log from automation_runs where automation_id=$1 order by started_at", [id]);
const used = async (s: S) => (await one("select coalesce(sum(consumed),0)::int from usage_counters where tenant_id=$1 and feature_key='automation_runs'", [s.tenant]));

describe("automations", () => {
  it("does its steps in order, once, and says an automation did it", async () => {
    const s = await setup(); const id = await live(s, [{ type: "assign", to: s.sales.id }, { type: "stage", stage: s.stages[s.names[1]!] }, { type: "follow_up", minutes: 60, text: "Call them" }, { type: "note", text: "Welcome call planned" }, { type: "task", text: "Send brochure", to: "owner", days: 1, priority: "high" }, { type: "notify", to: "owner", text: "Hot one" }]);
    const l = await lead(s); expect(await runs(id)).toMatchObject([{ status: "done", step: 6, lead_id: l }]); expect(await used(s)).toBe(1);
    expect(await sql("select assigned_to, stage_id, follow_up_note from leads where id=$1", [l])).toEqual([{ assigned_to: s.sales.id, stage_id: s.stages[s.names[1]!], follow_up_note: "Call them" }]);
    const acts = await sql("select kind, actor_user_id from lead_activities where lead_id=$1 and meta ? 'automation'", [l]); expect(acts.map((a) => a.kind).sort()).toEqual(["assigned", "follow_up", "note", "stage"]); expect(acts.every((a) => a.actor_user_id === null)).toBe(true);
    expect(await sql("select title, made_by, assigned_to, lead_id from tasks where tenant_id=$1", [s.tenant])).toEqual([{ title: "Send brochure", made_by: "automation", assigned_to: s.sales.id, lead_id: l }]);
    expect((await as(s.sales.id, (q) => q("select event from notifications where tenant_id=$1 order by id", [s.tenant]))).map((n) => n.event)).toEqual(expect.arrayContaining(["lead_new", "task_assigned", "automation_message"]));
  });
  it("never sets off another automation, or itself", async () => {
    const s = await setup(); const [a, b] = [s.stages[s.names[1]!], s.stages[s.names[2]!]]; const one_ = await live(s, [{ type: "stage", stage: b }], { trigger: "lead_stage", config: { stage: a } }), two = await live(s, [{ type: "stage", stage: a }], { trigger: "lead_stage", config: { stage: b } });
    const l = await lead(s); await call(s.user, "move_lead($1,$2,'')", [l, a]); expect([(await runs(one_)).length, (await runs(two)).length]).toEqual([1, 0]);
  });
  it("only touches the brand and leads it is for, and those that don’t fit cost nothing", async () => {
    const s = await setup(); const id = await live(s, [{ type: "only_if", field: "source", op: "is", value: "walk_in" }, { type: "note", text: "x" }], { brand: s.brand }); await lead(s); await lead(s, { brand: s.other, source: "walk_in" }); expect(await runs(id)).toEqual([]); expect(await used(s)).toBe(0); await lead(s, { source: "walk_in" }); expect(await runs(id)).toHaveLength(1);
  });
  it("waits, carries on later, and stops when turned off", async () => {
    const s = await setup(); const id = await live(s, [{ type: "note", text: "first" }, { type: "wait", minutes: 60 }, { type: "only_if", field: "contacted", op: "no" }, { type: "note", text: "second" }]); const l = await lead(s), l2 = await lead(s), l3 = await lead(s); const notes = (x: string) => one("select count(*) from lead_activities where lead_id=$1 and kind='note'", [x]);
    await sql("select run_automations()"); expect(await notes(l)).toBe(1); await call(s.user, "log_lead_activity($1,'call','Spoke',true)", [l2]); await sql("update automation_runs set resume_at=now() where automation_id=$1 and lead_id<>$2", [id, l3]); await sql("select run_automations()"); await sql("select run_automations()");
    expect(await notes(l)).toBe(2); expect(await notes(l2)).toBe(1); await call(s.user, "turn_off_automation($1)", [id]); await sql("update automation_runs set resume_at=now() where automation_id=$1", [id]); await sql("select run_automations()"); expect(await notes(l3)).toBe(1); expect((await runs(id)).map((r) => r.status).sort()).toEqual(["done", "stopped", "stopped"]); expect(await used(s)).toBe(3);
  });
  it("a broken step never loses the lead, undoes itself, and tells whoever turned it on", async () => {
    const s = await setup(); const id = await live(s, [{ type: "note", text: "kept" }, { type: "assign", to: s.sales.id }, { type: "note", text: "never" }]); await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [s.tenant, s.sales.id]); const l = await lead(s);
    expect(await runs(id)).toMatchObject([{ status: "failed", step: 2, log: [{ result: "ok" }, { result: "failed", why: "INVALID_ASSIGNEE" }] }]); expect(await one("select count(*) from lead_activities where lead_id=$1 and kind='note'", [l])).toBe(1); expect(await one("select count(*) from notifications where user_id=$1 and event='automation_failed'", [s.user])).toBe(1);
  });
  it("acts only with the rights its owner still has, within the plan", async () => {
    const s = await setup(); const id = await live(s, [{ type: "note", text: "x" }]); await sql("update automations set turned_on_by=$2 where id=$1", [id, s.sales.id]); await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [s.tenant, s.sales.id]); await lead(s); expect((await runs(id))[0]!.log).toMatchObject([{ why: "AUTOMATION_OWNER" }]);
    await sql("update automations set turned_on_by=$2 where id=$1", [id, s.user]); await sql("update usage_counters set consumed=2000 where tenant_id=$1 and feature_key='automation_runs'", [s.tenant]); await lead(s); expect((await runs(id))[1]).toMatchObject({ status: "failed", step: 0, log: [{ why: "LIMIT_REACHED:automation_runs" }] });
  });
  it("saving changes nothing until it is turned on again, and an earlier version can come back", async () => {
    const s = await setup(); const id = await live(s, [{ type: "note", text: "one" }]); await save(s, [{ type: "note", text: "two" }], { id }); const l = await lead(s); const last = (x: string) => one("select body from lead_activities where lead_id=$1 and kind='note'", [x]); expect(await last(l)).toBe("one"); await on(s, id, 2); expect(await last(await lead(s))).toBe("two");
    const first = await one("select id from automation_versions where automation_id=$1 and number=1", [id]); await call(s.user, "restore_automation($1,$2)", [id, first]); expect(await last(await lead(s))).toBe("two"); await on(s, id, 3); expect(await last(await lead(s))).toBe("one"); await expect(save(s, [{ type: "note", text: "x" }], { id, version: 1 })).rejects.toThrow(/EDIT_CONFLICT/);
    await call(s.user, "delete_automation($1)", [id]); expect(await runs(id)).toEqual([]);
  });
  it("a test changes nothing and says what would happen", async () => {
    const s = await setup(); const l = await lead(s); const id = await save(s, [{ type: "assign", to: "rotation" }, { type: "stage", stage: s.stages[s.names[1]!] }, { type: "task", text: "x", to: "", days: 0, priority: "low" }, { type: "only_if", field: "contacted", op: "yes" }, { type: "note", text: "x" }]);
    const before = await sql("select * from leads where id=$1", [l]); expect(await call(s.user, "test_automation($1,$2)", [id, l])).toMatchObject([{ result: "skip", why: "no_rotation" }, { result: "ok", stage: s.names[1] }, { result: "ok" }, { result: "stop" }]); expect(await sql("select * from leads where id=$1", [l])).toEqual(before); expect(await one("select count(*) from tasks where tenant_id=$1", [s.tenant])).toBe(0); expect(await used(s)).toBe(0);
  });
  it("runs on the clock once a day, and once for a lead nobody has called", async () => {
    const s = await setup(); const t = await one("select to_char((now() at time zone 'Asia/Kolkata') - interval '1 minute','HH24:MI')"); const day = await one("select extract(isodow from (now() at time zone 'Asia/Kolkata') - interval '1 minute')::int");
    const daily = await live(s, [{ type: "task", text: "Weekly offer", to: s.sales.id, days: 0, priority: "normal" }], { trigger: "schedule", config: { days: [day], time: t }, brand: s.brand }); await sql("select run_automations()"); expect(await runs(daily)).toEqual([]); // turned on after today's time
    await sql("update automations set turned_on_at=now()-interval '1 day' where id=$1", [daily]); await sql("select run_automations()"); await sql("select run_automations()"); expect(await runs(daily)).toHaveLength(1); expect(await one("select count(*) from tasks where tenant_id=$1 and title='Weekly offer'", [s.tenant])).toBe(1);
    const old = await lead(s); await sql("update leads set created_at=now()-interval '3 hours' where id=$1", [old]); const wait = await live(s, [{ type: "notify", to: s.user, text: "Call them" }], { trigger: "lead_waiting", config: { hours: 2 } }); await sql("select run_automations()"); expect(await runs(wait)).toEqual([]);
    await sql("update automations set turned_on_at=now()-interval '4 hours' where id=$1", [wait]); await sql("select run_automations()"); await sql("select run_automations()"); expect(await runs(wait)).toMatchObject([{ status: "done", lead_id: old }]);
  });
  it("imported leads set nothing off", async () => {
    const s = await setup(); const id = await live(s, [{ type: "note", text: "x" }]); await call(s.user, "import_leads($1,$2,$3,'other','unknown',false)", [s.tenant, s.brand, JSON.stringify([{ name: "A", phone: "9840177777" }])]); expect(await one("select count(*) from leads where tenant_id=$1", [s.tenant])).toBe(1); expect(await runs(id)).toEqual([]);
  });
  it("refuses what could not work, and people without the right", async () => {
    const s = await setup(); const bad = (steps: Step[], o = {}) => save(s, steps, o); await expect(bad([])).rejects.toThrow(/AUTOMATION_STEPS/); await expect(bad([{ type: "fax" }])).rejects.toThrow(/AUTOMATION_STEP:1:type/); await expect(bad([{ type: "note", text: "x" }, { type: "wait", minutes: 10 }])).rejects.toThrow(/STEP:2:last/); await expect(bad([{ type: "wait", minutes: 1 }, { type: "note", text: "x" }])).rejects.toThrow(/STEP:1:number/);
    await expect(bad([{ type: "note", text: "x" }], { trigger: "schedule", config: { days: [1], time: "09:00" } })).rejects.toThrow(/no_lead/); await expect(bad([{ type: "note", text: "x" }], { trigger: "schedule", config: { days: [8], time: "09:00" } })).rejects.toThrow(/AUTOMATION_TRIGGER/); await expect(bad([{ type: "only_if", field: "value", op: "at_least", value: "lots" }, { type: "note", text: "x" }])).rejects.toThrow(/condition/);
    await expect(save(s, [{ type: "note", text: "x" }], { by: s.sales.id })).rejects.toThrow(/FORBIDDEN/); const id = await save(s, [{ type: "note", text: "x" }]); expect(await as(s.sales.id, (q) => q("select id from automations where id=$1", [id]))).toEqual([]);
  });
  it("takes one of two paths, then carries on below them", async () => {
    const s = await setup(), m = { type: "merge" }, other = { type: "otherwise" }, split = { type: "split", field: "source", op: "is", value: "phone" }, note = (text: string) => ({ type: "note", text });
    const id = await live(s, [split, note("rang"), { type: "wait", minutes: 5 }, note("still rang"), other, note("came another way"), m, note("both")]);
    const notes = (l: string) => sql("select body from lead_activities where lead_id=$1 and kind='note' order by id", [l]).then((r) => r.map((x) => x.body)); const a = await lead(s), b = await lead(s, { source: "walk_in" });
    expect(await notes(a)).toEqual(["rang"]); expect(await notes(b)).toEqual(["came another way", "both"]); expect((await runs(id)).map((r) => [r.status, r.log[0].path])).toEqual([["waiting", "yes"], ["done", "no"]]);
    await sql("update automation_runs set resume_at=now() where automation_id=$1 and status='waiting'", [id]); await sql("select run_automations()"); expect(await notes(a)).toEqual(["rang", "still rang", "both"]);
    expect(((await call(s.user, "test_automation($1,$2)", [id, b])) as Step[]).map((o) => o.type)).toEqual(["split", "note", "note"]); expect(((await call(s.user, "test_automation($1,$2)", [id, a])) as Step[]).map((o) => o.type)).toEqual(["split", "note", "wait", "note", "note"]);
    const empty = await live(s, [{ ...split, value: "walk_in" }, note("only walk-ins"), other, m]); const c = await lead(s); expect((await runs(empty)).map((r) => r.status)).toEqual(["done"]); expect(await notes(c)).toEqual(["rang"]);
    const bad = (steps: Step[], o = {}) => save(s, steps, o); await expect(bad([split, note("x")])).rejects.toThrow(/AUTOMATION_STEP:2:path/); await expect(bad([split, other, m])).rejects.toThrow(/AUTOMATION_STEP:1:path_empty/); await expect(bad([note("x"), m])).rejects.toThrow(/:path/); await expect(bad([split, note("x"), m])).rejects.toThrow(/:path/); await expect(bad([split, split, note("x"), other, m, other, m])).rejects.toThrow(/AUTOMATION_STEP:2:path/);
    await expect(bad([split, note("x"), other, { type: "fax" }, m])).rejects.toThrow(/AUTOMATION_STEP:3:type/); await expect(bad([split, note("x"), other, note("y"), m], { trigger: "schedule", config: { days: [1], time: "09:00" } })).rejects.toThrow(/no_lead/); await expect(bad([{ ...split, value: "fax" }, note("x"), other, m])).rejects.toThrow(/AUTOMATION_STEP:1:condition/);
  });
});
