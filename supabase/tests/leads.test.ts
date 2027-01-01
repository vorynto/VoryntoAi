import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, newUser, one, pool, sql, staff, type Row } from "./helpers";
afterAll(() => pool.end());

type New = { lead?: object; source?: string; consent?: string; note?: string; to?: string | null };
const mobile = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
const create = (user: string, tenant: string, brand: string, o: New = {}) => as(user, (q) => q("select create_lead($1,$2,$3,$4,$5,$6,$7) r",
  [tenant, brand, JSON.stringify({ name: "Priya", phone: mobile(), ...o.lead }), o.source ?? "phone", o.consent ?? "unknown", o.note ?? "", o.to ?? null])).then((r) => r[0]!.r as { id: string; existing: boolean });
const lead = async (id: string) => (await sql("select l.*, s.name stage, s.kind from leads l join lead_stages s on s.id = l.stage_id where l.id=$1", [id]))[0]!;
const stage = (tenant: string, name: string) => one("select id from lead_stages where tenant_id=$1 and name=$2", [tenant, name]);
const move = (user: string, id: string, to: string, why = "") => as(user, (q) => q("select move_lead($1,$2,$3)", [id, to, why]));
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
const log = (id: string) => sql("select kind, body, meta from lead_activities where lead_id=$1 order by id", [id]);
const mails = (template: string, to: string) => sql("select payload from email_outbox where template=$1 and recipient=$2", [template, to]);
const sees = (user: string, id: string) => as(user, (q) => q("select id from leads where id=$1", [id])).then((r) => r.length === 1);
async function desk() { const c = await company("growth"); return { ...c, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; }
const form = (user: string, tenant: string, brand: string, o: { id?: string; to?: string; open?: boolean } = {}) =>
  call(user, "save_lead_form($1,$2,$3,'Book a visit','Tell us what you need',array['2 BHK',' 2 BHK ','','3 BHK'],'We will call you.',$4,$5)", [tenant, o.id ?? null, brand, o.to ?? null, o.open ?? true]) as Promise<string>;
const token = (id: string) => one("select token from lead_forms where id=$1", [id]) as Promise<string>;
const submit = (t: string, l: object, o: { message?: string; consent?: string; utm?: object } = {}) => one("select submit_lead_form($1,$2,$3,$4,$5)", [t, JSON.stringify(l), o.message ?? "", o.consent ?? "I agree to be contacted.", JSON.stringify(o.utm ?? {})]);

it("reads phone numbers the same way however they are typed", async () => {
  for (const p of ["9840012345", "+91 98400 12345", "098400-12345", "0091 9840012345", "919840012345", "+91 (98400) 12345"]) expect(await one("select app.phone_key($1)", [p]), p).toBe("919840012345");
  expect(await one("select app.phone_key('+65 9123 4567')")).toBe("6591234567"); expect(await one("select app.phone_key('044 2345 6789')")).toBe("914423456789");
  for (const p of ["", "123", "call me", "1".repeat(16)]) expect(await one("select app.phone_key($1)", [p]), p).toBeNull();
});

describe("adding leads", () => {
  it("starts a new lead with its owner, counts it once, and spots the same person", async () => {
    const s = await desk(); const phone = mobile();
    const a = await create(s.user, s.tenant, s.brand, { lead: { name: " Priya  ", phone, email: "Priya@Example.com", value_minor: "250000" }, note: "Asked about 2 BHK" });
    expect(await lead(a.id)).toMatchObject({ name: "Priya", email: "priya@example.com", stage: "New", assigned_to: s.user, value_minor: 250000, phone_key: `91${phone}` });
    expect(await create(s.user, s.tenant, s.brand, { lead: { name: "P", phone: `+91 ${phone}` } })).toEqual({ id: a.id, existing: true });
    expect((await create(s.user, s.tenant, s.brand, { lead: { name: "P", phone: "", email: "PRIYA@example.com" } })).existing).toBe(true);
    expect((await feature(s.tenant, "leads")).consumed).toBe(1);
    // Another brand has its own leads, and a closed lead can come back as a new one.
    expect((await create(s.user, s.tenant, await addBrand(s.user, s.tenant), { lead: { phone } })).existing).toBe(false);
    await move(s.user, a.id, await stage(s.tenant, "Converted")); expect((await create(s.user, s.tenant, s.brand, { lead: { phone } })).existing).toBe(false);
  });
  it("two people adding the same person at once make one lead", async () => {
    const s = await desk(); const phone = mobile(); const r = await Promise.all(Array.from({ length: 6 }, () => create(s.user, s.tenant, s.brand, { lead: { phone } })));
    expect(new Set(r.map((x) => x.id)).size).toBe(1); expect(r.filter((x) => !x.existing)).toHaveLength(1);
  });
  it("refuses leads nobody could contact, and bad values", async () => {
    const s = await desk(); const no = (l: object, e: RegExp) => expect(create(s.user, s.tenant, s.brand, { lead: l })).rejects.toThrow(e);
    await no({ phone: "" }, /LEAD_CONTACT_REQUIRED/); await no({ name: " " }, /LEAD_NAME_REQUIRED/); await no({ phone: "12" }, /INVALID_PHONE/); await no({ email: "a@b" }, /INVALID_EMAIL/);
    await no({ value_minor: "-5" }, /INVALID_LEAD_VALUE/); await no({ name: "x".repeat(121) }, /INVALID_LEAD/); await expect(create(s.user, s.tenant, s.brand, { source: "orkut" })).rejects.toThrow(/check constraint/);
    expect((await feature(s.tenant, "leads")).consumed).toBe(0);
  });
  it("stops at the monthly allowance", async () => {
    const s = await desk(); const admin = await staff();
    await as(admin.id, (q) => q("select admin_set_override($1,'leads',true,false,2,null,'Test limit')", [s.tenant]));
    await create(s.user, s.tenant, s.brand); await create(s.user, s.tenant, s.brand); await expect(create(s.user, s.tenant, s.brand)).rejects.toThrow(/LIMIT_REACHED:leads/);
    expect(await one("select count(*) from leads where tenant_id=$1", [s.tenant])).toBe(2);
  });
});

describe("who sees what", () => {
  it("sales executives see and change only their own leads; managers see all", async () => {
    const s = await desk(); const [ex, other, mgr, viewer] = [await addMember(s.tenant, s.user, "sales_executive"), await addMember(s.tenant, s.user, "sales_executive"), await addMember(s.tenant, s.user, "sales_manager"), await addMember(s.tenant, s.user, "viewer")];
    const phone = mobile(); const { id } = await create(ex.id, s.tenant, s.brand, { lead: { phone } });
    expect([await sees(ex.id, id), await sees(other.id, id), await sees(mgr.id, id), await sees(viewer.id, id)]).toEqual([true, false, true, false]);
    expect(await as(other.id, (q) => q("select * from lead_activities where lead_id=$1", [id]))).toEqual([]); expect((await call(other.id, "lead_report($1,'2020-01-01',null)", [s.tenant])).total).toBe(0);
    const contacted = await stage(s.tenant, "Contacted");
    for (const [f, p] of [["move_lead($1,$2,'')", [id, contacted]], ["assign_lead($1,$2)", [id, other.id]], ["log_lead_activity($1,'note','x',false)", [id]], ["set_lead_follow_up($1,null,'')", [id]], ["update_lead($1,1,'{}','phone','unknown')", [id]], ["delete_lead($1)", [id]]] as const)
      await expect(call(other.id, f, [...p]), f).rejects.toThrow(/NOT_FOUND/);
    // A duplicate held by someone else is refused without saying who, and without opening it.
    await expect(create(other.id, s.tenant, s.brand, { lead: { phone } })).rejects.toThrow(/LEAD_HELD/);
    for (const [f, p] of [["assign_lead($1,$2)", [id, other.id]], ["delete_lead($1)", [id]]] as const) await expect(call(ex.id, f, [...p]), f).rejects.toThrow(/FORBIDDEN/);
    await expect(create(ex.id, s.tenant, s.brand, { to: other.id })).rejects.toThrow(/FORBIDDEN/); await expect(create(viewer.id, s.tenant, s.brand)).rejects.toThrow(/FORBIDDEN/);
    await call(mgr.id, "assign_lead($1,$2)", [id, other.id]); expect([await sees(ex.id, id), await sees(other.id, id)]).toEqual([false, true]); expect(await mails("lead_new", other.email)).toHaveLength(1);
    await expect(call(mgr.id, "assign_lead($1,$2)", [id, viewer.id])).rejects.toThrow(/INVALID_ASSIGNEE/); await expect(call(mgr.id, "assign_lead($1,$2)", [id, (await newUser()).id])).rejects.toThrow(/INVALID_ASSIGNEE/);
  });
  it("brand limits apply to leads, even your own", async () => {
    const s = await desk(); const b2 = await addBrand(s.user, s.tenant); const m = await addMember(s.tenant, s.user, "sales_manager", [s.brand]);
    const mine = await create(s.user, s.tenant, s.brand); const hidden = await create(s.user, s.tenant, b2); expect([await sees(m.id, mine.id), await sees(m.id, hidden.id)]).toEqual([true, false]);
    await sql("update leads set assigned_to=$2 where id=$1", [hidden.id, m.id]); expect(await sees(m.id, hidden.id)).toBe(false); await expect(create(m.id, s.tenant, b2)).rejects.toThrow(/FORBIDDEN/);
    expect((await call(m.id, "export_leads($1,null)", [s.tenant])) as Row[]).toHaveLength(1); await expect(call(m.id, "export_leads($1,$2)", [s.tenant, b2])).rejects.toThrow(/FORBIDDEN/);
  });
  it("staff see leads only with support access, and cannot change them", async () => {
    const s = await desk(); const { id } = await create(s.user, s.tenant, s.brand); const h = await staff("support_executive"); expect(await sees(h.id, id)).toBe(false);
    await as(h.id, (q) => q("select admin_grant_support_access($1,'Customer ticket 99')", [s.tenant])); expect(await sees(h.id, id)).toBe(true); await expect(call(h.id, "delete_lead($1)", [id])).rejects.toThrow(/NOT_FOUND/);
  });
  it("a company that stops paying can read its leads but not add any", async () => {
    const s = await desk(); const { id } = await create(s.user, s.tenant, s.brand); await sql("update subscriptions set status='suspended' where tenant_id=$1", [s.tenant]);
    expect(await sees(s.user, id)).toBe(true); await expect(create(s.user, s.tenant, s.brand)).rejects.toThrow(/FORBIDDEN/); await expect(call(s.user, "log_lead_activity($1,'note','x',false)", [id])).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("working a lead", () => {
  it("records the history, refuses stale edits, and asks why a lead was lost", async () => {
    const s = await desk(); const phone = mobile(); const { id } = await create(s.user, s.tenant, s.brand, { lead: { phone } });
    const edit = (v: number, l: object, consent = "unknown") => call(s.user, "update_lead($1,$2,$3,'phone',$4)", [id, v, JSON.stringify({ name: "Priya", phone, ...l }), consent]);
    await edit(1, { city: "Chennai" }, "granted"); await expect(edit(1, { city: "Salem" })).rejects.toThrow(/EDIT_CONFLICT/); await edit(2, { city: "Chennai" }, "granted"); expect((await lead(id)).version).toBe(2);
    await call(s.user, "set_lead_follow_up($1,now()+interval '1 day','Send brochure')", [id]); await expect(call(s.user, "set_lead_follow_up($1,now()-interval '1 day','')", [id])).rejects.toThrow(/INVALID_FOLLOW_UP/);
    await call(s.user, "log_lead_activity($1,'call','Wants a visit',true)", [id]); expect(await lead(id)).toMatchObject({ follow_up_at: null, last_contact_at: expect.any(Date) }); await expect(call(s.user, "log_lead_activity($1,'note',' ',false)", [id])).rejects.toThrow(/NOTE_REQUIRED/);
    await call(s.user, "set_lead_follow_up($1,now()+interval '1 day','Again')", [id]); const lost = await stage(s.tenant, "Lost"); await expect(move(s.user, id, lost)).rejects.toThrow(/LOST_REASON_REQUIRED/); await move(s.user, id, lost, "Bought elsewhere");
    expect(await lead(id)).toMatchObject({ kind: "lost", lost_reason: "Bought elsewhere", follow_up_at: null }); await expect(call(s.user, "set_lead_follow_up($1,now()+interval '1 day','')", [id])).rejects.toThrow(/LEAD_CLOSED/);
    expect((await log(id)).map((x) => x.kind)).toEqual(["created", "edited", "consent", "follow_up", "call", "follow_up", "stage"]);
    const b = await desk(); await expect(move(s.user, id, await stage(b.tenant, "New"))).rejects.toThrow(/NOT_FOUND/);
  });
  it("deleting removes every trace of the person", async () => {
    const s = await desk(); const ex = await addMember(s.tenant, s.user, "sales_executive"); const secret = `Zx${randomUUID().slice(0, 8)}`; const { id } = await create(s.user, s.tenant, s.brand, { lead: { name: secret }, note: secret, to: ex.id });
    await call(s.user, "delete_lead($1)", [id]);
    for (const t of ["leads", "lead_activities", "audit_logs", "email_outbox"]) expect(await one(`select count(*) from ${t} x where to_jsonb(x)::text like $1`, [`%${secret}%`]), t).toBe(0);
    expect(await sql("select 1 from audit_logs where action='lead.deleted' and entity_id=$1", [id])).toHaveLength(1);
  });
  it("emails the holder once when a follow-up is due", async () => {
    const s = await desk(); const ex = await addMember(s.tenant, s.user, "sales_executive"); const { id } = await create(ex.id, s.tenant, s.brand);
    await sql("update leads set follow_up_at = now() - interval '1 minute', follow_up_note='Call back' where id=$1", [id]); await Promise.all([sql("select run_lead_reminders()"), sql("select run_lead_reminders()")]);
    expect((await mails("lead_follow_up", ex.email)).map((m) => m.payload)).toMatchObject([{ lead: id, note: "Call back" }]);
    await sql("update leads set reminded_at=null where id=$1", [id]); await sql("update tenant_memberships set status='disabled' where user_id=$1", [ex.id]); await sql("select run_lead_reminders()"); expect(await mails("lead_follow_up", ex.email)).toHaveLength(1);
  });
});

describe("pipeline", () => {
  it("can be renamed, reordered and extended, but not broken", async () => {
    const s = await desk(); const list = () => sql("select id, name, kind from lead_stages where tenant_id=$1 order by sort_order", [s.tenant]); const save = (x: object[], u = s.user) => call(u, "save_lead_stages($1,$2)", [s.tenant, JSON.stringify(x)]);
    const now = await list(); expect(now.map((x) => x.kind)).toEqual([...Array(6).fill("open"), "won", "lost"]); await create(s.user, s.tenant, s.brand);
    await expect(save(now.slice(1))).rejects.toThrow(/STAGE_IN_USE:New/); await expect(save(now.slice(0, 7))).rejects.toThrow(/INVALID_STAGES/); await expect(save([now[0]!, now[6]!, now[7]!, { name: "new" }])).rejects.toThrow(/INVALID_STAGES/);
    await save([{ name: "Site visit" }, now[0]!, { ...now[6], name: "Booked" }, now[7]!]); expect((await list()).map((x) => x.name)).toEqual(["Site visit", "New", "Booked", "Lost"]);
    const theirs = await desk(); const foreign = await one("select id from lead_stages where tenant_id=$1 limit 1", [theirs.tenant]); await expect(save([...(await list()), { id: foreign, name: "Stolen" }])).rejects.toThrow(/INVALID_STAGES/);
    await expect(save(await list(), (await addMember(s.tenant, s.user, "sales_executive")).id)).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("import and export", () => {
  const load = (s: Awaited<ReturnType<typeof desk>>, rows: object[], share = false, user = s.user) => call(user, "import_leads($1,$2,$3,'event','unknown',$4)", [s.tenant, s.brand, JSON.stringify(rows), share]);
  it("adds good rows, joins repeats, and says why others were skipped", async () => {
    const s = await desk(); const phone = mobile(); const rows = [{ name: "A", phone }, { name: "A again", phone: `0${phone}` }, { name: "", phone: mobile() }, { name: "C", phone: "12" }, { name: "D", email: "d@x.test", note: "Met at the fair" }];
    expect(await load(s, rows)).toEqual({ added: 2, existing: 1, skipped: [{ row: 3, reason: "LEAD_NAME_REQUIRED" }, { row: 4, reason: "INVALID_PHONE" }] }); expect(await load(s, rows)).toMatchObject({ added: 0, existing: 3 }); expect((await feature(s.tenant, "leads")).consumed).toBe(2);
    await expect(load(s, [])).rejects.toThrow(/IMPORT_SIZE/); await expect(load(s, rows, false, (await addMember(s.tenant, s.user, "sales_executive")).id)).rejects.toThrow(/FORBIDDEN/);
    expect(await call(s.user, "export_leads($1,$2)", [s.tenant, s.brand])).toHaveLength(2); expect(await one("select metadata->>'count' from audit_logs where tenant_id=$1 and action='leads.exported'", [s.tenant])).toBe("2");
  });
  it("shares an import out evenly, and imports nothing if it would pass the allowance", async () => {
    const s = await desk(); const [a, b] = [await addMember(s.tenant, s.user, "sales_executive"), await addMember(s.tenant, s.user, "sales_executive")]; await call(s.user, "set_lead_rotation($1,$2)", [s.tenant, [a.id, b.id]]);
    await load(s, Array.from({ length: 6 }, () => ({ name: "L", phone: mobile() })), true); expect((await sql("select count(*) n from leads where tenant_id=$1 group by assigned_to", [s.tenant])).map((r) => r.n)).toEqual([3, 3]);
    await as((await staff()).id, (q) => q("select admin_set_override($1,'leads',true,false,8,null,'Test limit')", [s.tenant])); await expect(load(s, Array.from({ length: 3 }, () => ({ name: "L", phone: mobile() })))).rejects.toThrow(/LIMIT_REACHED:leads:2/); expect(await one("select count(*) from leads where tenant_id=$1", [s.tenant])).toBe(6);
  });
  it("a thousand rows finish well inside the time limit", async () => {
    const s = await desk(); const t = Date.now(); expect(await load(s, Array.from({ length: 1000 }, (_, i) => ({ name: `L${i}`, phone: `9${String(700000000 + i)}` })))).toMatchObject({ added: 1000 }); expect(Date.now() - t).toBeLessThan(6000);
  });
});

describe("enquiry forms", () => {
  it("takes an enquiry, gives leads out in turn, and records the consent and campaign", async () => {
    const s = await desk(); const [a, b] = [await addMember(s.tenant, s.user, "sales_executive"), await addMember(s.tenant, s.user, "sales_executive")]; await call(s.user, "set_lead_rotation($1,$2)", [s.tenant, [a.id, b.id]]);
    const id = await form(s.user, s.tenant, s.brand); const t = await token(id); expect(await one("select get_lead_form($1)", [t])).toMatchObject({ open: true, title: "Book a visit", options: ["2 BHK", "3 BHK"] });
    const phone = mobile(); expect(await submit(t, { name: "Ravi", phone, interest: "3 BHK", value_minor: "99", campaign: "forged" }, { message: "Call after 6", utm: { utm_campaign: "diwali", evil: "x" } })).toBe(true); await submit(t, { name: "Sita", phone: mobile() });
    const [first, second] = await sql("select * from leads where form_id=$1 order by created_at", [id]); expect(new Set([first!.assigned_to, second!.assigned_to])).toEqual(new Set([a.id, b.id]));
    expect(first).toMatchObject({ source: "form", consent: "granted", campaign: "diwali", utm: { utm_campaign: "diwali" }, value_minor: null }); expect((await log(first!.id))[0]).toMatchObject({ kind: "created", body: "Call after 6", meta: { consent: "I agree to be contacted." } });
    // The same person again: one lead, a note of it, and nothing they typed replaces what is there.
    expect(await submit(t, { name: "Somebody Else", phone, email: "new@x.test", interest: "2 BHK" })).toBe(true); expect(await lead(first!.id)).toMatchObject({ name: "Ravi", interest: "3 BHK", email: "new@x.test" }); expect((await log(first!.id))[1]).toMatchObject({ kind: "enquiry", meta: { name: "Somebody Else" } });
    // Someone who asked to be left alone stays that way, whoever types their number.
    await sql("update leads set consent='declined' where id=$1", [first!.id]); await submit(t, { name: "Ravi", phone }); expect((await lead(first!.id)).consent).toBe("declined");
    expect((await feature(s.tenant, "leads")).consumed).toBe(2); await expect(submit(t, { name: "X", phone: mobile() }, { consent: "" })).rejects.toThrow(/CONSENT_REQUIRED/);
  });
  it("closes when told to, when the plan stops, or when the allowance runs out, and says so once", async () => {
    const s = await desk(); const id = await form(s.user, s.tenant, s.brand); const t = await token(id); const go = () => submit(t, { name: "R", phone: mobile() });
    await form(s.user, s.tenant, s.brand, { id, open: false }); expect(await go()).toBe(false); await form(s.user, s.tenant, s.brand, { id }); expect(await go()).toBe(true); expect(await mails("lead_new", s.owner.email)).toHaveLength(1);
    await as((await staff()).id, (q) => q("select admin_set_override($1,'leads',true,false,1,null,'Test limit')", [s.tenant])); expect(await go()).toBe(false); expect(await go()).toBe(false); expect(await mails("lead_limit", s.owner.email)).toHaveLength(1);
    expect(await one("select get_lead_form('nope')")).toBeNull(); await expect(form((await addMember(s.tenant, s.user, "sales_executive")).id, s.tenant, s.brand)).rejects.toThrow(/FORBIDDEN/);
  });
  it("falls back to taking turns when the chosen person has left", async () => {
    const s = await desk(); const [a, b] = [await addMember(s.tenant, s.user, "sales_executive"), await addMember(s.tenant, s.user, "sales_executive")]; await call(s.user, "set_lead_rotation($1,$2)", [s.tenant, [b.id]]); const id = await form(s.user, s.tenant, s.brand, { to: a.id }); const t = await token(id);
    await submit(t, { name: "R", phone: mobile() }); await sql("update tenant_memberships set status='disabled' where user_id=$1", [a.id]); await submit(t, { name: "S", phone: mobile() });
    expect((await sql("select assigned_to from leads where form_id=$1 order by created_at", [id])).map((r) => r.assigned_to)).toEqual([a.id, b.id]);
  });
});

it("the report adds up", async () => {
  const s = await desk(); const ids = []; for (let i = 0; i < 4; i++) ids.push((await create(s.user, s.tenant, s.brand, { lead: { value_minor: "1000", campaign: i ? "diwali" : "" }, source: i ? "referral" : "phone" })).id);
  await move(s.user, ids[1]!, await stage(s.tenant, "Converted")); await move(s.user, ids[2]!, await stage(s.tenant, "Lost"), "Too far"); await call(s.user, "log_lead_activity($1,'call','',false)", [ids[3]]);
  expect(await call(s.user, "lead_report($1,now()-interval '1 day',null)", [s.tenant])).toMatchObject({ total: 4, won: 1, lost: 1, waiting: 1, won_value: 1000, open_value: 2000,
    sources: [{ key: "referral", total: 3, won: 1, lost: 1 }, { key: "phone", total: 1 }], campaigns: [{ key: "diwali", total: 3 }], people: [{ key: s.user, total: 4, waiting: 1 }] });
});

describe("scores", () => {
  const score = (id: string) => one("select score from lead_scores where lead_id=$1", [id]); const why = (user: string, id: string) => as(user, (q) => q("select * from why_lead_score($1)", [id]));
  it("rises with interest, and shows every reason", async () => {
    const s = await desk(); const cold = await create(s.user, s.tenant, s.brand, { source: "other" }); expect(await score(cold.id)).toBe(35);
    const warm = await create(s.user, s.tenant, s.brand, { source: "referral", consent: "granted", lead: { interest: "2 BHK", value_minor: "100", email: `${randomUUID()}@example.com` } }); expect(await score(warm.id)).toBe(80);
    expect(await why(s.user, warm.id)).toEqual([["start", 20], ["direct", 15], ["fresh", 15], ["interest", 10], ["agreed", 10], ["value", 5], ["reach", 5]].map(([, points]) => ({ reason: expect.any(String), points })));
    expect(Number(await one("select sum(points) from app.lead_points((select l from leads l where id=$1))", [warm.id]))).toBe(80);
    await call(s.user, "log_lead_activity($1,'meeting','',false)", [cold.id]); expect(await score(cold.id)).toBe(50); await move(s.user, cold.id, await stage(s.tenant, "Contacted")); expect(await score(cold.id)).toBe(60); await call(s.user, "log_lead_activity($1,'meeting','',false)", [warm.id]); await move(s.user, warm.id, await stage(s.tenant, "Contacted")); expect(await score(warm.id)).toBe(100);
  });
  it("falls when a lead goes quiet, once a day", async () => {
    const s = await desk(), l = await create(s.user, s.tenant, s.brand, { source: "other" }); await sql("update lead_activities set created_at = now() - interval '40 days' where lead_id=$1", [l.id]); await sql("update leads set created_at = now() - interval '40 days' where id=$1", [l.id]); expect(await score(l.id)).toBe(0);
    await sql("update lead_scores set score = 90, scored_at = now() - interval '2 days' where lead_id=$1", [l.id]); expect(Number(await one("select run_lead_scores()"))).toBeGreaterThan(0); expect(await score(l.id)).toBe(0); await sql("update lead_scores set score = 90 where lead_id=$1", [l.id]); await one("select run_lead_scores()"); expect(await score(l.id)).toBe(90);
  });
  it("is gone for closed leads and people who said no, and comes back", async () => {
    const s = await desk(), l = await create(s.user, s.tenant, s.brand); await move(s.user, l.id, await stage(s.tenant, "Converted")); expect(await score(l.id)).toBeUndefined(); await move(s.user, l.id, await stage(s.tenant, "New")); expect(await score(l.id)).toBeGreaterThan(0);
    expect(await score((await create(s.user, s.tenant, s.brand, { consent: "declined" })).id)).toBeUndefined();
  });
  it("is seen only by people who can see the lead", async () => {
    const s = await desk(), l = await create(s.user, s.tenant, s.brand), other = await desk(), sales = await addMember(s.tenant, s.user, "sales_executive");
    for (const u of [other.user, sales.id]) { expect(await as(u, (q) => q("select * from lead_scores where lead_id=$1", [l.id]))).toEqual([]); expect(await why(u, l.id)).toEqual([]); expect(await as(u, (q) => q("select * from app.points_for($1)", [l.id]))).toEqual([]); }
    await call(s.user, "assign_lead($1,$2)", [l.id, sales.id]); expect(await why(sales.id, l.id)).not.toEqual([]); await expect(as(s.user, (q) => q("update lead_scores set score=100"))).rejects.toThrow(/permission denied/);
  });
});
