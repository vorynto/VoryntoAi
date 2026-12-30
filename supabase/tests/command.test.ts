import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";

afterAll(() => pool.end());
beforeAll(async () => { await sql("delete from ai_jobs"); });

type Desk = { user: string; tenant: string; brand: string };
const desk = async (plan = "growth"): Promise<Desk> => { const c = await company(plan); return { tenant: c.tenant, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; };
const request = async (s: Desk, text = "Make a Diwali poster", key = randomUUID() as string, user = s.user) => (await as(user, (q) => q("select request_command($1,$2,$3,$4) id", [s.tenant, s.brand, text, key])))[0]!.id as string;
const claim = async () => (await one("select claim_ai_job('test', 60)")) as Row | null;
const command = async (id: string) => (await sql("select * from commands where id=$1", [id]))[0]!;
const steps = (id: string) => sql("select * from command_steps where command_id=$1 order by position", [id]);
const credits = async (t: string) => { const f = await feature(t, "ai_credits"); return [f.consumed, f.reserved]; };
const poster = { kind: "poster", title: "Diwali", details: { format: "a4", brief: { message: "Our Diwali sale" } } };
const post = { kind: "post", title: "Diwali", details: { channels: ["facebook"], at: null, brief: { message: "Our Diwali sale" } } };
const task = { kind: "task", title: "Call the printer", details: { details: "", priority: "normal", due: null } };
const entry = { kind: "calendar", title: "Diwali", details: { kind: "campaign", notes: "", from: "2027-11-01", to: "2027-11-05" } };
const check = { kind: "site_check", title: "Check the website", details: {} };
const finish = (j: Row, list: object[], o: { reply?: string; elsewhere?: string[]; made?: string } = {}) => one("select complete_command_job($1,$2,$3,$4,$5,$6)", [j.id, j.token, o.reply ?? "", JSON.stringify(list), o.elsewhere ?? [], o.made ?? "local"]);
async function planned(s: Desk, list: object[], user = s.user) { await sql("update ai_jobs set status='cancelled' where status='queued'"); const id = await request(s, undefined, undefined, user); expect(await finish((await claim())!, list)).toBe(true); return id; }
const run = async (s: Desk, id: string, version?: number, user = s.user) => (await as(user, async (q) => q("select run_command($1,$2) r", [id, version ?? (await command(id)).version])))[0]!.r as { started: number; problems: number };
const fact = async (s: Desk, title: string, body: string, brand: string | null = null, user = s.user) => (await as(user, (q) => q("select save_fact($1,null,$2,'other',$3,$4,'') id", [s.tenant, brand, title, body])))[0]!.id as string;

describe("facts", () => {
  it("only facts that share words with the request go to the planner, and only this brand's", async () => {
    const s = await desk(), other = await addBrand(s.user, s.tenant, "Second");
    const returns = await fact(s, "Return policy", "Bring it back within 7 days"), secret = await fact(s, "Returns for the other brand", "No returns", other); await fact(s, "Parking", "Behind the shop");
    const id = await request(s, "What is our policy on returned items?"); expect((await command(id)).fact_ids).toEqual([returns]); expect(secret).toBeTruthy();
    const j = (await claim())!; expect(j.facts).toEqual([{ kind: "other", title: "Return policy", body: "Bring it back within 7 days" }]); await finish(j, []);
    // Words that mean something to a search engine are only words here.
    for (const odd of ["'; drop table x; --", "a & b | !c \\ '", "??!"]) { await finish((await request(s, odd), (await claim())!), []); }
  });
  it("needs the right to edit brands, and the module", async () => {
    const s = await desk(), writer = await addMember(s.tenant, s.user, "content_writer"); await expect(fact(s, "x", "y", null, writer.id)).rejects.toThrow(/FORBIDDEN/);
    const id = await fact(s, "x", "y"); expect(await as(writer.id, (q) => q("select title from knowledge_facts where id=$1", [id]))).toHaveLength(1); await expect(as(writer.id, (q) => q("select delete_fact($1)", [id]))).rejects.toThrow(/FORBIDDEN/);
    await expect(fact(s, " ", "y")).rejects.toThrow(/INVALID_FACT/); await sql("update knowledge_facts set checked_at = now() - interval '1 year' where id=$1", [id]);
    await as(s.user, (q) => q("select confirm_fact($1)", [id])); expect(await one("select checked_at > now() - interval '1 minute' from knowledge_facts where id=$1", [id])).toBe(true);
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.command_center',false,'test'), ($1,'module.whatsapp',false,'test')", [s.tenant]); await expect(fact(s, "z", "y")).rejects.toThrow(/FEATURE_LOCKED/); await expect(request(s)).rejects.toThrow(/FORBIDDEN/);
  });
  it("someone limited to one brand can't see or change another brand's facts", async () => {
    const s = await desk(), other = await addBrand(s.user, s.tenant, "Second"); const manager = await addMember(s.tenant, s.user, "marketing_manager", [s.brand]); const id = await fact(s, "Hidden", "y", other);
    expect(await as(manager.id, (q) => q("select id from knowledge_facts where id=$1", [id]))).toEqual([]); await expect(as(manager.id, (q) => q("select delete_fact($1)", [id]))).rejects.toThrow(/NOT_FOUND/); await expect(fact(s, "x", "y", other, manager.id)).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("requests", () => {
  it("holds one credit, uses it when a model planned, and returns it when rules did", async () => {
    const s = await desk(), key = randomUUID(); const id = await request(s, "Make a poster", key); expect(await request(s, "Make a poster", key)).toBe(id); expect(await credits(s.tenant)).toEqual([0, 1]);
    const j = (await claim())!; expect(j).toMatchObject({ kind: "command.plan", input: { request: "Make a poster", can: ["poster", "post", "task", "calendar", "site_check"] } });
    expect(await finish(j, [poster], { reply: "One poster." })).toBe(true); expect(await finish(j, [poster])).toBe(false); expect(await credits(s.tenant)).toEqual([1, 0]);
    expect(await command(id)).toMatchObject({ status: "ready", reply: "One poster.", made_with: "local" }); expect(await steps(id)).toMatchObject([{ kind: "poster", status: "proposed", result_id: null }]);
    await request(s); await finish((await claim())!, [], { made: "rules" }); expect(await credits(s.tenant)).toEqual([1, 0]);
  });
  it("still plans with no credits left, and then lets no model be used", async () => {
    const s = await desk(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'ai_credits',true,0,'test')", [s.tenant]);
    await sql("update ai_providers set is_enabled=true, model='m' where key='local'");
    try { const id = await request(s); expect((await claim())!.providers).toEqual([]); await as(s.user, (q) => q("select cancel_command($1)", [id])); expect((await command(id)).status).toBe("cancelled");
      const t = await desk(); await request(t); expect((await claim())!.providers).toMatchObject([{ key: "local" }]); } finally { await sql("update ai_providers set is_enabled=false where key='local'"); }
  });
  it("offers only what this person could do, and explains the rest", async () => {
    const s = await desk(), writer = await addMember(s.tenant, s.user, "content_writer"); const id = await request(s, "Everything please", undefined, writer.id); const j = (await claim())!;
    expect(j.input.can).toContain("post"); expect(j.input.can).not.toContain("poster"); await finish(j, [poster, post], { elsewhere: ["video"] });
    expect((await steps(id)).map((x) => x.kind)).toEqual(["post"]); expect((await command(id)).elsewhere.sort()).toEqual(["poster", "video"]);
    const viewer = await addMember(s.tenant, s.user, "viewer"); await expect(request(s, "x y z", undefined, viewer.id)).rejects.toThrow(/FORBIDDEN/); expect(await as(viewer.id, (q) => q("select id from commands where id=$1", [id]))).toEqual([]);
  });
  it("a failed job marks the request and gives the credit back", async () => {
    const s = await desk(), id = await request(s), j = (await claim())!; await one("select fail_ai_job($1,$2,'internal',false)", [j.id, j.token]); expect(await command(id)).toMatchObject({ status: "failed", failure: "internal" }); expect(await credits(s.tenant)).toEqual([0, 0]);
    await expect(run(s, id)).rejects.toThrow(/COMMAND_CLOSED/);
  });
  it("refuses a plan that is too long or holds an unknown kind", async () => {
    const s = await desk(); await request(s); const j = (await claim())!; await expect(finish(j, Array(11).fill(task))).rejects.toThrow(/INVALID_PLAN/); await expect(finish(j, [task], { elsewhere: ["anything"] })).rejects.toThrow(/check constraint/);
    expect(await finish(j, [{ kind: "delete_everything", title: "x", details: {} }, task]).catch((e: Error) => e.message)).toMatch(/check constraint/); await finish(j, [task]);
  });
});

describe("approval", () => {
  it("starts nothing before the approval, then each step becomes the real thing", async () => {
    const s = await desk(), id = await planned(s, [poster, post, task, entry]); const made = async () => Promise.all(["designs", "social_posts", "tasks", "calendar_entries"].map((t) => one(`select count(*) from ${t} where tenant_id=$1`, [s.tenant])));
    expect(await made()).toEqual([0, 0, 0, 0]); expect(await run(s, id)).toEqual({ started: 4, problems: 0 }); expect(await made()).toEqual([1, 1, 1, 1]); expect((await command(id)).status).toBe("done");
    const done = await steps(id); expect(done.every((x) => x.status === "done" && x.decided_by === s.user)).toBe(true); expect(await one("select status from designs where id=$1", [done[0]!.result_id])).toBe("generating"); expect(await one("select assigned_to from tasks where id=$1", [done[2]!.result_id])).toBe(s.user);
    expect((await feature(s.tenant, "poster_generations")).reserved).toBe(1); expect(await run(s, id)).toEqual({ started: 0, problems: 0 }); expect(await made()).toEqual([1, 1, 1, 1]);
    expect(await sql("select actor_type, action from audit_logs where tenant_id=$1 and action like 'command.%' order by id", [s.tenant])).toEqual([{ actor_type: "user", action: "command.requested" }, { actor_type: "ai_agent", action: "command.planned" }, { actor_type: "user", action: "command.approved" }]);
  });
  it("two approvals at the same moment do the work once", async () => {
    const s = await desk(), id = await planned(s, [task, entry]); const r = await Promise.allSettled([run(s, id, 1), run(s, id, 1), run(s, id, 1)]); expect(r.filter((x) => x.status === "fulfilled" && x.value.started === 2)).toHaveLength(1);
    expect(await one("select count(*) from tasks where tenant_id=$1", [s.tenant])).toBe(1);
  });
  it("approves exactly what was on the screen", async () => {
    const s = await desk(), id = await planned(s, [task, entry]); const [first, second] = await steps(id); const seen = (await command(id)).version;
    await as(s.user, (q) => q("select save_command_step($1,$2,'Call Ravi',$3)", [first!.id, seen, JSON.stringify(task.details)])); await expect(run(s, id, seen)).rejects.toThrow(/EDIT_CONFLICT/);
    await expect(as(s.user, (q) => q("select skip_command_step($1,$2,true)", [second!.id, seen]))).rejects.toThrow(/EDIT_CONFLICT/); await as(s.user, (q) => q("select skip_command_step($1,$2,true)", [second!.id, seen + 1]));
    expect(await run(s, id)).toEqual({ started: 1, problems: 0 }); expect(await one("select title from tasks where tenant_id=$1", [s.tenant])).toBe("Call Ravi"); expect(await one("select count(*) from calendar_entries where tenant_id=$1", [s.tenant])).toBe(0);
    await expect(as(s.user, async (q) => q("select save_command_step($1,$2,'Late','{}')", [first!.id, (await command(id)).version]))).rejects.toThrow(/COMMAND_CLOSED/);
  });
  it("a step that can't be done says why and waits, while the others go ahead", async () => {
    const s = await desk(), id = await planned(s, [check, { ...poster, details: { format: "a4", brief: { message: "" } } }, { ...entry, details: { ...entry.details, from: "not a day" } }, task]);
    expect(await run(s, id)).toEqual({ started: 1, problems: 3 }); expect((await steps(id)).map((x) => x.error)).toEqual(["SITE_REQUIRED", "INVALID_BRIEF", "INVALID_STEP", null]); expect((await command(id)).status).toBe("ready");
    const [a, b, c] = await steps(id); const save = async (x: Row, d: object) => as(s.user, async (q) => q("select save_command_step($1,$2,$3,$4)", [x.id, (await command(id)).version, x.title, JSON.stringify(d)]));
    await as(s.user, (q) => q("select add_site($1,$2,'https://example.com',true)", [s.tenant, s.brand])); await save(b!, poster.details); await save(c!, entry.details); expect(a).toBeTruthy();
    expect(await run(s, id)).toEqual({ started: 3, problems: 0 }); expect(await one("select count(*) from tasks where tenant_id=$1", [s.tenant])).toBe(1);
  });
  it("a limit reached stops that step only, and nothing is charged for it", async () => {
    const s = await desk(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'poster_generations',true,1,'test')", [s.tenant]); const id = await planned(s, [poster, poster]);
    expect(await run(s, id)).toEqual({ started: 1, problems: 1 }); expect((await steps(id))[1]!.error).toBe("LIMIT_REACHED:poster_generations"); expect(await one("select count(*) from designs where tenant_id=$1", [s.tenant])).toBe(1);
  });
  it("the approver's own rights decide, not those of whoever asked", async () => {
    const s = await desk(), id = await planned(s, [poster, post]); const writer = await addMember(s.tenant, s.user, "content_writer"); expect(await run(s, id, undefined, writer.id)).toEqual({ started: 1, problems: 1 }); expect((await steps(id))[0]!.error).toBe("FORBIDDEN:no_permission");
  });
  it("cancelling keeps what was done and drops the rest", async () => {
    const s = await desk(), id = await planned(s, [task, check]); await run(s, id); await as(s.user, (q) => q("select cancel_command($1)", [id])); expect((await steps(id)).map((x) => x.status)).toEqual(["done", "skipped"]); expect((await command(id)).status).toBe("done");
    await expect(as(s.user, (q) => q("select cancel_command($1)", [id]))).rejects.toThrow(/NOT_CANCELLABLE/);
  });
});
