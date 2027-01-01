import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, as, company, feature, one, pool, sql, staff, type Row } from "./helpers";
const ai = (on: boolean) => sql("update ai_providers set is_enabled=$1, model='m' where key='local'", [on]);
let c: Awaited<ReturnType<typeof company>>, me: string, other: string;
beforeAll(async () => { await sql("delete from ai_jobs"); await ai(false); c = await company("starter"); me = c.owner.id; other = (await addMember(c.tenant, me, "viewer")).id; });
afterAll(async () => { await ai(false); await pool.end(); });
const askAs = async (user: string, text: string, follows: string | null = null) => (await as(user, (q) => q("select ask_help($1,$2,$3) id", [c.tenant, text, follows])))[0]!.id as string;
const question = async (id: string) => (await sql("select * from help_questions where id=$1", [id]))[0]!;
const claim = async (id: string) => { await sql("update ai_jobs set status='cancelled' where status='queued' and entity_id<>$1", [id]); return (await one("select claim_ai_job('test', 60)")) as Row; };
const answer = (j: Row, text: string, articles: string[]) => one("select complete_help_answer($1,$2,$3,$4,'local')", [j.id, j.token, text, articles]);

describe("without AI", () => {
  it("shows the articles that match, or says there are none", async () => {
    const q = await question(await askAs(me, "How do I invite a colleague?")); expect(q.status).toBe("articles"); expect(q.articles[0]).toBe("invite-your-team"); expect(q.articles.length).toBeLessThanOrEqual(3);
    expect(await question(await askAs(me, "zxqv blorp"))).toMatchObject({ status: "none", articles: [], answer: "" }); expect(await one("select count(*) from ai_jobs where kind='help.answer' and tenant_id=$1", [c.tenant])).toBe(0);
  });
  it("follows a new subject, and falls back to the old one", async () => { const a = await askAs(me, "How do I invite a colleague?"), b = await askAs(me, "How do I make a poster?", a), d = await askAs(me, "And then?", b); expect((await question(b)).articles[0]).toBe("make-a-poster"); expect((await question(d)).articles[0]).toBe("make-a-poster"); });
  it("never shows a draft", async () => { await sql("insert into help_articles (slug, section, title, body, is_published) values ('blorp-draft','guides','Blorp','Blorp',false) on conflict (slug) do nothing"); expect((await question(await askAs(me, "What is blorp?"))).status).toBe("none"); });
  it("is private to whoever asked", async () => { const id = await askAs(other, "How do I make a poster?"); expect(await as(me, (q) => q("select id from help_questions where id=$1", [id]))).toEqual([]); expect(await as(other, (q) => q("select id from help_questions where id=$1", [id]))).toHaveLength(1); await expect(askAs(me, "And then?", id)).rejects.toThrow(/NOT_FOUND/); });
  it("works while the workspace is suspended", async () => { await sql("update tenants set status='suspended' where id=$1", [c.tenant]); try { expect((await question(await askAs(me, "Why is my workspace read-only?"))).articles).toContain("workspace-is-read-only"); } finally { await sql("update tenants set status='active' where id=$1", [c.tenant]); } });
  it("refuses an empty or endless question", async () => { for (const t of ["  ", "hi", "x".repeat(501)]) await expect(askAs(me, t)).rejects.toThrow(/INVALID_HELP_QUESTION/); });
});
describe("with AI", () => {
  beforeAll(() => ai(true)); afterAll(() => ai(false));
  it("sends the question and articles only, keeps an answer with its article, and uses no credits", async () => {
    const id = await askAs(me, "How do I invite a colleague?"), j = await claim(id); expect(j).toMatchObject({ kind: "help.answer", brand: null, help: { question: "How do I invite a colleague?", before: null } }); expect(j.help.articles[0]).toMatchObject({ slug: "invite-your-team" }); expect(Object.keys(j.help)).toHaveLength(3);
    await expect(askAs(me, "And then?", id)).rejects.toThrow(/HELP_THINKING/); await answer(j, "Open Team.", ["invite-your-team"]); expect(await question(id)).toMatchObject({ status: "answered", answer: "Open Team.", articles: ["invite-your-team"] });
    const f = await feature(c.tenant, "ai_credits"); expect([f.consumed, f.reserved]).toEqual([0, 0]); await as(me, (q) => q("select rate_help($1,false)", [id]));
    const next = await askAs(me, "And then?", id); expect((await claim(next)).help.before).toEqual({ question: "How do I invite a colleague?", answer: "Open Team." }); await expect(askAs(me, "Again?", id)).rejects.toThrow(/HELP_MOVED_ON/);
  });
  it("throws away an answer without an article it was given", async () => { for (const [text, from] of [["Free for ever.", []], ["Free for ever.", ["make-a-video"]], ["", ["invite-your-team"]]] as const) { const id = await askAs(me, "How do I invite a colleague?"), j = await claim(id); j.help.articles.some((a: Row) => a.slug === "make-a-video") && expect.fail("pick another"); await answer(j, text, [...from]); expect(await question(id)).toMatchObject({ status: "articles", answer: "" }); } });
  it("reads every article when the question is in another language", async () => { const j = await claim(await askAs(me, "என் குழுவை எப்படி சேர்ப்பது?")); expect(j.help.articles.length).toBeGreaterThan(6); });
  it("shows articles when AI fails or is slow, and answers while suspended", async () => {
    const id = await askAs(me, "How do I make a poster?"), j = await claim(id); await one("select fail_ai_job($1,$2,'x',false)", [j.id, j.token]); expect((await question(id)).status).toBe("articles");
    const slow = await askAs(me, "How do I make a poster?"); await sql("update help_questions set created_at=now()-interval '46 seconds' where id=$1", [slow]); await askAs(me, "Anyone there?", slow); expect((await question(slow)).status).toBe("articles");
    await sql("update tenants set status='suspended' where id=$1", [c.tenant]); try { const s = await askAs(me, "How do I pay?"); expect((await claim(s)).kind).toBe("help.answer"); } finally { await sql("update tenants set status='active' where id=$1", [c.tenant]); }
  });
  it("stops paying for answers after the day's share", async () => { await sql("update platform_settings set value='{\"person_per_day\":1,\"company_per_day\":60}' where key='help_assistant'"); try { expect((await question(await askAs(me, "How do I make a poster?"))).status).toBe("articles"); expect((await question(await askAs(other, "How do I make a poster?"))).status).toBe("thinking"); } finally { await sql("update platform_settings set value='{\"person_per_day\":20,\"company_per_day\":60}' where key='help_assistant'"); } });
});
it("links a question to the ticket it became, and tells writers what is missing without saying who asked", async () => {
  const id = await askAs(me, "Can blorp juggle?"), t = (await as(me, (q) => q("select open_ticket($1,'Blorp','question','normal','x') r", [c.tenant])))[0]!.r.id; await as(me, (q) => q("select link_help_ticket($1,$2)", [id, t])); expect((await question(id)).ticket_id).toBe(t);
  const theirs = (await as(other, (q) => q("select open_ticket($1,'Mine','question','normal','x') r", [c.tenant])))[0]!.r.id; await expect(as(me, (q) => q("select link_help_ticket($1,$2)", [id, theirs]))).rejects.toThrow(/NOT_FOUND/);
  const writer = await staff("content_admin"), rows = await as(writer.id, (q) => q("select * from admin_help_gaps()")); expect(rows.map((r) => r.question)).toContain("Can blorp juggle?"); expect(rows.some((r) => r.status === "unhelpful")).toBe(true); expect(rows.some((r) => r.status === "articles")).toBe(true); expect(rows.map((r) => r.question)).not.toContain("Why is my workspace read-only?"); expect(Object.keys(rows[0]!)).toEqual(["question", "status", "asked_at"]); await expect(as(me, (q) => q("select * from admin_help_gaps()"))).rejects.toThrow(/FORBIDDEN/);
});
it("forgets questions after 90 days", async () => { const id = await askAs(me, "How do I make a poster?"); await sql("update help_questions set created_at=now()-interval '91 days' where id=$1", [id]); await sql("select run_support()"); expect(await question(id)).toBeUndefined(); });
