import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";
const ai = (on: boolean) => sql("update ai_providers set is_enabled=$1, model='m' where key='local'", [on]);
beforeAll(async () => { await sql("delete from ai_jobs"); await ai(false); });
afterAll(async () => { await ai(false); await pool.end(); });
/** Calling is an add-on, so it is switched on for the company here. */
const allow = (tenant: string) => sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.voice',true,'test')", [tenant]);
type Desk = { user: string; tenant: string; brand: string; assistant: string };
const QUESTIONS = ["What is your name?", "Which day suits you?"];
const setup = async (user: string, tenant: string, brand: string, o: { questions?: string[]; on?: boolean; from?: number; to?: number; days?: number[]; minutes?: number; language?: string; greeting?: string } = {}) => (await as(user, (q) => q("select save_voice_assistant($1,$2,$3,$4,$5,$6,'Goodbye.',$7,$8,$9,$10) id", [tenant, brand, o.on ?? true, o.language ?? "en", o.greeting ?? "Welcome to Kaveri.", o.questions ?? QUESTIONS, o.minutes ?? 5, o.days ?? [1, 2, 3, 4, 5, 6, 7], o.from ?? 10, o.to ?? 21])))[0]!.id as string;
async function desk(questions?: string[]): Promise<Desk> { const c = await company("growth"); await allow(c.tenant); const user = c.owner.id, brand = await addBrand(user, c.tenant); return { user, tenant: c.tenant, brand, assistant: await setup(user, c.tenant, brand, { questions }) }; }
const start = async (d: Desk, way = "in", lead: string | null = null, user = d.user) => (await as(user, (q) => q("select start_practice_call($1,$2,$3) id", [d.assistant, way, lead])))[0]!.id as string;
const call = async (id: string) => (await sql("select * from voice_calls where id=$1", [id]))[0]!;
const lines = async (id: string) => (await sql("select who, body from voice_lines where call_id=$1 order by id", [id])).map((l) => `${l.who}: ${l.body}`);
const say = async (d: Desk, id: string, text: string, seen?: number, user = d.user) => { const at = seen ?? (await call(id)).last_line; await as(user, (q) => q("select speak_as_caller($1,$2,$3)", [id, text, at])); };
const last = async (id: string) => (await lines(id)).at(-1)!;
const claim = async (id: string) => { await sql("update ai_jobs set status='cancelled' where status='queued' and entity_id<>$1", [id]); return (await one("select claim_ai_job('test', 60)")) as Row | null; };
const turn = (j: Row, o: { wants?: string; answered?: boolean; asked?: boolean; reply?: string; facts?: string[]; made?: string } = {}) => one("select complete_call_turn($1,$2,$3,$4,$5,$6,$7,$8)", [j.id, j.token, o.wants ?? "continue", o.answered ?? false, o.asked ?? false, o.reply ?? "", o.facts ?? [], o.made ?? "local"]);
const credits = async (t: string) => { const f = await feature(t, "ai_credits"); return [f.consumed, f.reserved]; };
const lead = async (d: Desk, consent = "granted", phone = `9840${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`) => (await as(d.user, (q) => q("select create_lead($1,$2,$3,'phone',$4,'',null) r", [d.tenant, d.brand, JSON.stringify({ name: "Meena", phone }), consent])))[0]!.r;

describe("a practice call without AI", () => {
  it("says it is a machine, asks the script in order, and keeps the caller's own words", async () => {
    const d = await desk(), id = await start(d); expect(await lines(id)).toEqual(["assistant: Welcome to Kaveri. This is an automated assistant. What is your name?"]);
    await say(d, id, "Meena"); expect(await last(id)).toBe("assistant: Which day suits you?"); await say(d, id, "Friday, after 5");
    expect(await call(id)).toMatchObject({ status: "ended", outcome: "completed", answers: [{ question: QUESTIONS[0], answer: "Meena" }, { question: QUESTIONS[1], answer: "Friday, after 5" }], to_follow_up: [] }); expect(await last(id)).toBe("assistant: Goodbye."); expect(await credits(d.tenant)).toEqual([0, 0]);
  });
  it("notes a question for the team and asks its own again", async () => {
    const d = await desk(), id = await start(d); await say(d, id, "How much is delivery?"); expect(await last(id)).toBe("assistant: I’ve noted that, and someone from our team will call you about it. What is your name?"); expect(await call(id)).toMatchObject({ step: 1, to_follow_up: ["How much is delivery?"], answers: [] });
  });
  it("listens first when there is no script", async () => {
    const d = await desk([]), id = await start(d); expect(await last(id)).toMatch(/How can we help you\?$/); await say(d, id, "I want to change my order"); expect(await last(id)).toMatch(/Is there anything else\?$/); await say(d, id, "No, thanks"); expect(await call(id)).toMatchObject({ outcome: "completed", to_follow_up: ["I want to change my order"] });
  });
  it.each([["Please don’t call me again", "stop"], ["STOP", "stop"], ["Can I speak to a real person?", "person"], ["நபர்", "person"], ["ok bye", "completed"]])("%s ends as %s", async (text, outcome) => { const d = await desk(), id = await start(d); await say(d, id, text); expect((await call(id)).outcome).toBe(outcome); await expect(say(d, id, "Hello?")).rejects.toThrow(/CALL_ENDED/); });
  it("ends when time is up, and doesn't hear the same words twice", async () => {
    const d = await desk(), id = await start(d), seen = (await call(id)).last_line; await say(d, id, "Meena"); await expect(say(d, id, "Meena", seen)).rejects.toThrow(/CALL_MOVED_ON/); await sql("update voice_calls set seconds=301 where id=$1", [id]); await say(d, id, "Friday"); expect(await call(id)).toMatchObject({ outcome: "too_long", answers: [{}, {}] });
  });
  it("speaks the chosen language, and a change of settings leaves a running call alone", async () => { const d = await desk(), id = await start(d); await setup(d.user, d.tenant, d.brand, { language: "ta", questions: ["உங்கள் பெயர் என்ன?"] }); await say(d, id, "Meena"); expect(await last(id)).toBe(`assistant: ${QUESTIONS[1]}`); expect(await last(await start(d))).toContain("இது ஒரு தானியங்கி உதவியாளர்."); });
});
describe("with AI", () => {
  beforeAll(() => ai(true)); afterAll(() => ai(false));
  it("answers from a fact, goes back to the script, and uses one credit for the whole call", async () => {
    const d = await desk(), f = (await as(d.user, (q) => q("select save_fact($1,null,null,'price','Delivery','₹40','') id", [d.tenant])))[0]!.id; const id = await start(d); await say(d, id, "How much is delivery?"); const j = (await claim(id))!;
    expect(j).toMatchObject({ kind: "call.turn", call: { question: QUESTIONS[0], facts: [{ id: f }], lines: [{ from: "assistant" }, { from: "caller", text: "How much is delivery?" }] } }); await expect(say(d, id, "Hello?")).rejects.toThrow(/CALL_THINKING/);
    expect(await turn(j, { asked: true, reply: "Delivery is ₹40.", facts: [f] })).toBe(true); expect(await last(id)).toBe(`assistant: Delivery is ₹40. ${QUESTIONS[0]}`); expect(await credits(d.tenant)).toEqual([1, 0]);
    await say(d, id, "Meena"); await turn((await claim(id))!, { answered: true }); expect((await call(id)).step).toBe(2); expect(await credits(d.tenant)).toEqual([1, 0]);
  });
  it("won't say anything without this company's fact behind it", async () => { const d = await desk(), o = await desk(), f = (await as(o.user, (q) => q("select save_fact($1,null,null,'price','Delivery','Free','') id", [o.tenant])))[0]!.id; const id = await start(d); await say(d, id, "Delivery?"); await turn((await claim(id))!, { asked: true, reply: "It’s free.", facts: [f] }); expect(await last(id)).not.toContain("free"); expect((await call(id)).to_follow_up).toEqual(["Delivery?"]); });
  it("falls back to the script when AI fails, is slow, or runs out", async () => {
    const d = await desk(), id = await start(d); await say(d, id, "Meena"); const j = (await claim(id))!; await one("select fail_ai_job($1,$2,'x',false)", [j.id, j.token]); expect(await call(id)).toMatchObject({ step: 2, waiting: false }); expect(await credits(d.tenant)).toEqual([0, 0]);
    await say(d, id, "Hmm"); await sql("update ai_jobs set created_at=now()-interval '31 seconds' where entity_id=$1 and status='queued'", [id]); await say(d, id, "Friday"); expect((await call(id)).outcome).toBe("completed"); expect(await credits(d.tenant)).toEqual([0, 0]);
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'ai_credits',true,0,'test')", [d.tenant]); const two = await start(d); await say(d, two, "Meena"); expect((await call(two)).step).toBe(2);
  });
  it("hanging up cancels the work and gives the credit back", async () => { const d = await desk(), id = await start(d); await say(d, id, "Meena"); const j = (await claim(id))!; await as(d.user, (q) => q("select hang_up($1)", [id])); expect((await call(id)).outcome).toBe("hung_up"); expect(await turn(j, { answered: true })).toBe(false); expect(await credits(d.tenant)).toEqual([0, 0]); });
});
describe("who may be called", () => {
  const why = async (d: Desk, l: string, at = "2027-01-06T12:00:00+05:30") => one("select app.call_blockers(a, l, $3) from voice_assistants a, leads l where a.id=$1 and l.id=$2", [d.assistant, l, at]);
  const id = (l: any) => (typeof l === "string" ? l : l.id ?? l.lead_id) as string;
  it("only someone who agreed, in the chosen hours in India", async () => {
    const d = await desk(), yes = id(await lead(d)); expect(await why(d, yes)).toEqual([]); expect(await why(d, id(await lead(d, "unknown")))).toEqual(["no_consent"]); expect(await why(d, id(await lead(d, "declined")))).toEqual(["declined"]);
    expect(await why(d, yes, "2027-01-06T09:59:00+05:30")).toEqual(["hours"]); expect(await why(d, yes, "2027-01-06T21:00:00+05:30")).toEqual(["hours"]); await setup(d.user, d.tenant, d.brand, { days: [1], on: false }); expect(await why(d, yes)).toEqual(["off", "hours"]);
  });
  it("nobody on the do-not-call list however the number is typed, and nobody at all once calls are stopped", async () => {
    const d = await desk(), l = id(await lead(d, "granted", "98400 77777")); await as(d.user, (q) => q("select block_number($1,'+91 98400-77777','asked us')", [d.tenant])); expect(await why(d, l)).toEqual(["blocked"]); await as(d.user, (q) => q("select stop_all_calls($1,true)", [d.tenant])); expect(await why(d, l)).toEqual(["stopped", "blocked"]);
    await as(d.user, (q) => q("select unblock_number($1,(select id from voice_blocks where tenant_id=$1)), stop_all_calls($1,false)", [d.tenant])); expect(await why(d, l)).toEqual([]);
  });
  it("shows it on the practice call, which goes when the lead is deleted", async () => { const d = await desk(), l = id(await lead(d, "unknown")), c = await start(d, "out", l); expect((await call(c)).blocked_by).toContain("no_consent"); await as(d.user, (q) => q("select delete_lead($1)", [l])); expect(await call(c)).toBeUndefined(); });
});
it("needs the permission, the brand and sensible settings", async () => {
  const d = await desk(), viewer = await addMember(d.tenant, d.user, "sales_executive"), c = await start(d); expect(await as(viewer.id, (q) => q("select id from voice_calls where id=$1", [c]))).toHaveLength(1);
  await expect(start(d, "in", null, viewer.id)).rejects.toThrow(/FORBIDDEN/); await expect(say(d, c, "x", undefined, viewer.id)).rejects.toThrow(/FORBIDDEN/); await expect(start(d, "sideways")).rejects.toThrow(/INVALID_CALL/); await expect(start(d, "out", randomUUID())).rejects.toThrow(/NOT_FOUND/);
  for (const [o, e] of [[{ from: 9 }, /HOURS/], [{ to: 22 }, /HOURS/], [{ from: 12, to: 12 }, /HOURS/], [{ days: [] }, /HOURS/], [{ days: [8] }, /HOURS/], [{ minutes: 16 }, /ASSISTANT/], [{ greeting: " " }, /ASSISTANT/], [{ language: "fr" }, /ASSISTANT/], [{ questions: Array(9).fill("Q?") }, /QUESTIONS/]] as const) await expect(setup(d.user, d.tenant, d.brand, o as object)).rejects.toThrow(e);
  await expect(as(d.user, (q) => q("select block_number($1,'12','')", [d.tenant]))).rejects.toThrow(/INVALID_PHONE/);
});
