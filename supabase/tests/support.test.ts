import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, as, company, newUser, one, pool, sql, staff } from "./helpers";
afterAll(() => pool.end());
const open = (user: string, tenant: string, priority = "normal", subject = "Poster is blank") => as(user, (q) => q("select open_ticket($1,$2,'problem',$3,'It stays empty') r", [tenant, subject, priority])).then((r) => r[0]!.r as { id: string; message: string });
const say = (user: string, id: string, body = "More") => as(user, (q) => q("select reply_to_ticket($1,$2) id", [id, body])).then((r) => r[0]!.id as string);
const answer = (user: string, id: string, then: string, body = "Hello") => as(user, (q) => q("select admin_reply_ticket($1,$2,$3) id", [id, body, then])).then((r) => r[0]!.id as string);
const ticket = async (id: string) => (await sql("select *, extract(epoch from reply_due_at - now())/3600 hours from support_tickets where id=$1", [id]))[0]!;
const file = (user: string, message: string, mime = "image/jpeg") => as(user, (q) => q("select add_support_file(gen_random_uuid(),$1,'a.jpg',$2,10)", [message, mime]));
const seen = (user: string | null, id: string) => as(user, (q) => q("select kind, body from support_messages where ticket_id=$1 order by created_at", [id]));
const mails = (template: string, id: string) => sql("select recipient from email_outbox where template=$1 and payload->>'ticket'=$2", [template, id]).then((r) => r.map((x) => x.recipient));

describe("support tickets", () => {
  let c: Awaited<ReturnType<typeof company>>, admin: Awaited<ReturnType<typeof staff>>, helper: typeof admin, finance: typeof admin, writer: typeof admin, other: typeof admin;
  beforeAll(async () => { c = await company("starter"); [admin, helper, finance] = await Promise.all([staff(), staff("support_executive"), staff("finance_admin")]); writer = await addMember(c.tenant, c.owner.id, "content_writer"); other = await addMember(c.tenant, c.owner.id, "viewer"); });

  it("runs from a question to a rating, telling the right people", async () => {
    const t = await open(writer.id, c.tenant); expect((await ticket(t.id)).hours).toBeCloseTo(24, 0); expect(await mails("support_ticket", t.id)).toEqual(expect.arrayContaining([admin.email, helper.email])); expect(await mails("support_ticket", t.id)).not.toContain(finance.email);
    await answer(helper.id, t.id, "note", "Looks like a font bug"); expect((await ticket(t.id)).status).toBe("open");
    await answer(helper.id, t.id, "waiting", "Which browser?"); expect(await ticket(t.id)).toMatchObject({ status: "waiting", reply_due_at: null, assigned_to: helper.id, replies: 1, late_replies: 0 });
    expect(await one("select count(*) from notifications where user_id=$1 and event='support_reply' and data->>'ticket'=$2", [writer.id, t.id])).toBe(1); expect(await mails("support_reply", t.id)).toEqual([writer.email]);
    // Notes stay with staff, whoever in the company looks.
    for (const u of [writer.id, c.owner.id]) expect((await seen(u, t.id)).map((m) => m.kind)).toEqual(["customer", "staff"]); expect((await seen(helper.id, t.id)).map((m) => m.kind)).toEqual(["customer", "note", "staff"]);
    await say(writer.id, t.id, "Chrome"); expect(await mails("support_message", t.id)).toEqual([helper.email]); const due = (await ticket(t.id)).reply_due_at; await say(writer.id, t.id, "On Windows"); expect((await ticket(t.id)).reply_due_at).toEqual(due);
    await expect(as(writer.id, (q) => q("select rate_ticket($1,'good','')", [t.id]))).rejects.toThrow(/TICKET_NOT_RATEABLE/);
    await answer(helper.id, t.id, "solved", "Fixed"); await expect(as(c.owner.id, (q) => q("select rate_ticket($1,'good','')", [t.id]))).rejects.toThrow(/FORBIDDEN/); await as(writer.id, (q) => q("select rate_ticket($1,'good','Quick')", [t.id])); expect(await ticket(t.id)).toMatchObject({ status: "solved", rating: "good", rating_note: "Quick" });
    await say(writer.id, t.id, "It’s back"); expect(await ticket(t.id)).toMatchObject({ status: "open", solved_at: null });
  });

  it("is seen by its writer and by managers, and by no one else", async () => {
    const t = await open(writer.id, c.tenant); expect(await seen(other.id, t.id)).toEqual([]); expect((await seen(c.owner.id, t.id)).length).toBe(1); expect(await seen(finance.id, t.id)).toEqual([]);
    for (const x of ["reply_to_ticket($1,'x')", "solve_ticket($1)", "rate_ticket($1,'good','')"]) await expect(as(other.id, (q) => q(`select ${x}`, [t.id])), x).rejects.toThrow(/NOT_FOUND/);
    await expect(answer(finance.id, t.id, "waiting")).rejects.toThrow(/FORBIDDEN/); await expect(answer(writer.id, t.id, "waiting")).rejects.toThrow(/FORBIDDEN/);
    for (const x of ["admin_support_summary()", "admin_support_team()"]) await expect(as(c.owner.id, (q) => q(`select ${x}`))).rejects.toThrow(/FORBIDDEN/);
    // Someone removed from the company loses their tickets with it.
    await sql("update tenant_memberships set status='disabled' where user_id=$1", [other.id]); await expect(open(other.id, c.tenant)).rejects.toThrow(/FORBIDDEN/);
  });

  it("works while the company is suspended", async () => {
    const x = await company("starter"); await sql("update tenants set status='suspended' where id=$1", [x.tenant]); const t = await open(x.owner.id, x.tenant); await say(x.owner.id, t.id); expect((await seen(x.owner.id, t.id)).length).toBe(2);
  });

  it("gives priority support a shorter target, from the settings", async () => {
    const x = await company("starter"); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, is_unlimited, reason) values ($1,'priority_support',true,true,'Test')", [x.tenant]);
    const [a, b] = [await open(x.owner.id, x.tenant), await open(x.owner.id, x.tenant, "urgent")]; expect((await ticket(a.id)).hours).toBeCloseTo(8, 0); expect((await ticket(b.id)).hours).toBeCloseTo(2, 0); expect((await ticket(a.id)).has_priority).toBe(true);
    await as(admin.id, (q) => q("select admin_update_ticket($1,'open','urgent','problem',$2)", [a.id, helper.id])); expect((await ticket(a.id)).hours).toBeCloseTo(2, 0); expect(await mails("support_assigned", a.id)).toEqual([helper.email]);
    await expect(as(admin.id, (q) => q("select admin_update_ticket($1,'open','urgent','problem',$2)", [a.id, finance.id]))).rejects.toThrow(/INVALID_SUPPORT_ASSIGNEE/);
  });

  it("counts late replies once, reminds once, and closes after a week", async () => {
    const t = await open(writer.id, c.tenant); await sql("update support_tickets set reply_due_at = now() - interval '1 hour' where id=$1", [t.id]);
    await Promise.all([sql("select run_support()"), sql("select run_support()")]); await sql("select run_support()"); const late = await mails("support_late", t.id); expect(new Set(late).size).toBe(late.length); expect(late).toContain(helper.email);
    const s = (await as(admin.id, (q) => q("select admin_support_summary() r")))[0]!.r; expect(s.late).toBeGreaterThan(0);
    await answer(helper.id, t.id, "solved"); expect((await ticket(t.id)).late_replies).toBe(1); await sql("select run_support()"); expect((await ticket(t.id)).status).toBe("solved");
    await sql("update support_tickets set solved_at = now() - interval '8 days' where id=$1", [t.id]); await sql("select run_support()"); expect((await ticket(t.id)).status).toBe("closed");
    await expect(say(writer.id, t.id)).rejects.toThrow(/TICKET_CLOSED/); await expect(answer(helper.id, t.id, "waiting")).rejects.toThrow(/TICKET_CLOSED/); await answer(helper.id, t.id, "note");
  });

  it("takes files only for a message you have just written", async () => {
    const t = await open(writer.id, c.tenant); await file(writer.id, t.message); await expect(file(c.owner.id, t.message)).rejects.toThrow(/NOT_FOUND/); await expect(file(writer.id, t.message, "text/html")).rejects.toThrow(/check constraint/);
    const files = (u: string, m: string) => as(u, (q) => q("select id from support_files where message_id=$1", [m])).then((r) => r.length); expect([await files(writer.id, t.message), await files(c.owner.id, t.message), await files(finance.id, t.message), await files(helper.id, t.message)]).toEqual([1, 1, 0, 1]);
    const note = await answer(helper.id, t.id, "note"); await file(helper.id, note); expect([await files(writer.id, note), await files(helper.id, note)]).toEqual([0, 1]);
    await file(writer.id, t.message); await file(writer.id, t.message); await expect(file(writer.id, t.message)).rejects.toThrow(/SUPPORT_TOO_MANY_FILES/);
    await sql("update support_messages set created_at = now() - interval '1 hour' where id=$1", [note]); await expect(file(helper.id, note)).rejects.toThrow(/NOT_FOUND/);
  });

  it("refuses empty messages, bad values and floods", async () => {
    const x = await company("starter"); const t = await open(x.owner.id, x.tenant); await expect(say(x.owner.id, t.id, "  ")).rejects.toThrow(/SUPPORT_MESSAGE_REQUIRED/); await expect(open(x.owner.id, x.tenant, "extreme")).rejects.toThrow(/check constraint/); await expect(open(x.owner.id, x.tenant, "low", " ")).rejects.toThrow(/SUPPORT_SUBJECT_REQUIRED/); await expect(answer(helper.id, t.id, "delete")).rejects.toThrow(/INVALID_TICKET/);
    await expect((async () => { for (let i = 0; i < 45; i++) await say(x.owner.id, t.id, `m${i}`); })()).rejects.toThrow(/SUPPORT_TOO_MANY/);
    for (const s of ["update support_tickets set status='closed'", "insert into support_messages (tenant_id) values (null)", "delete from support_files", "update help_articles set body='x'", "select run_support()"]) await expect(as(x.owner.id, (q) => q(s)), s).rejects.toThrow(/permission denied/);
  });
});

describe("help articles", () => {
  const save = (user: string, id: string | null, version: number, slug: string, on: boolean, body = "Text") => as(user, (q) => q("select admin_save_article($1,$2,$3,'guides','A title','',$4,$5,5) id", [id, version, slug, body, on])).then((r) => r[0]!.id as string);
  const listed = (slug: string) => as(null, (q) => q("select get_help() r")).then((r) => (r[0]!.r as { slug: string }[]).some((a) => a.slug === slug));
  it("shows visitors only what is published, and keeps two editors from overwriting each other", async () => {
    const editor = await staff("content_admin"), slug = `t-${(await newUser()).id.slice(0, 8)}`; const id = await save(editor.id, null, 0, slug, false); expect(await listed(slug)).toBe(false); await save(editor.id, id, 1, slug, true); expect(await listed(slug)).toBe(true);
    await expect(save(editor.id, id, 1, slug, true)).rejects.toThrow(/EDIT_CONFLICT/); await expect(save(editor.id, null, 0, slug, true)).rejects.toThrow(/duplicate/); await expect(save(editor.id, null, 0, `${slug}-b`, true, " ")).rejects.toThrow(/ARTICLE_REQUIRED/);
    const u = await newUser(), money = await staff("finance_admin"); for (const x of [u, money]) { await expect(save(x.id, id, 2, slug, false)).rejects.toThrow(/FORBIDDEN/); expect(await as(x.id, (q) => q("select id from help_articles"))).toEqual([]); }
    await as(editor.id, (q) => q("select admin_delete_article($1)", [id])); expect(await listed(slug)).toBe(false); await expect(as(null, (q) => q("select * from help_articles"))).rejects.toThrow(/permission denied/);
  });
});
