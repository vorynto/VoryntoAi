import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql, type Row } from "./helpers";
afterAll(() => pool.end());
const RUN = Date.now().toString(36), DAY = 86_400_000, india = (t: number) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
const day = (n: number) => india(Date.now() + n * DAY), at = (d: string, time: string) => new Date(`${d}T${time}:00+05:30`).toISOString();
const all = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ day: d, from: "10:00", to: "12:00" }));
const FIELDS = { title: "Site visit", intro: "", minutes: 30, gap_minutes: 0, place_kind: "visit", place: "12 Anna Salai", hours: all as unknown, notice_hours: 0, days_ahead: 10, stage: "", open: true };
async function setup(o: Partial<typeof FIELDS> = {}, two = false) {
  const c = await company("growth"), brand = await addBrand(c.owner.id, c.tenant), hosts = [c.owner.id]; if (two) hosts.push((await addMember(c.tenant, c.owner.id, "sales_executive")).id);
  const save = (f: object, h: (string | null)[] = hosts, page: string | null = null, who = c.owner.id) => as(who, (q) => q("select save_booking_page($1,$2,$3,$4,$5) id", [c.tenant, page, brand, JSON.stringify({ ...FIELDS, ...o, ...f }), h])).then((r) => r[0]!.id as string);
  const page = await save({}), token = (await one("select token from booking_pages where id=$1", [page])) as string;
  const see = (from: string | null = null, visit: string | null = null) => one("select get_booking_page($1,$2,$3)", [token, from, visit]) as Promise<Row>;
  const book = (start: string, p: { phone?: string; email?: string; name?: string } = {}, note = "") => one("select book_appointment($1,$2,$3,$4,'I agree','{\"utm_campaign\":\"diwali\"}')", [token, start, JSON.stringify({ name: p.name ?? "Ravi", phone: p.phone ?? `98${Math.floor(1e7 + Math.random() * 8.9e7)}`, email: p.email ?? "" }), note]) as Promise<string>;
  const row = async (t: string) => (await sql("select * from appointments where token=$1", [t]))[0]!;
  return { ...c, brand, hosts, save, page, token, see, book, row };
}
const times = (p: Row, d: string): string[] => ((p.days as Row[]).find((x) => x.day === d)?.times ?? []).map((t: string) => new Date(t).toISOString());
const lead = (c: { tenant: string; owner: { id: string }; brand: string }, phone: string, extra = {}, who = c.owner.id) => as(who, (q) => q("select create_lead($1,$2,$3,'phone','granted','',$4) r", [c.tenant, c.brand, JSON.stringify({ name: "Meena", phone, ...extra }), who])).then((r) => (r[0]!.r as Row).id as string);
const visit = (who: string, l: string, start: string, host: string, tell = false) => as(who, (q) => q("select create_appointment($1,'Meeting',$2,30,$3,'phone','','',$4) id", [l, start, host, tell])).then((r) => r[0]!.id as string);

describe("a booking page", () => {
  it("offers the hours that are set, and only what's left of them", async () => {
    const s = await setup({ gap_minutes: 10 }), d = day(2); let p = await s.see(); expect(p).toMatchObject({ open: true, title: "Site visit", minutes: 30 });
    expect(times(p, d)).toEqual(["10:00", "10:40", "11:20"].map((t) => at(d, t))); await s.book(at(d, "10:40")); p = await s.see(); expect(times(p, d)).toEqual(["10:00", "11:20"].map((t) => at(d, t)));
    for (const t of ["10:40", "10:10", "13:00"]) await expect(s.book(at(d, t)), t).rejects.toThrow(/TIME_TAKEN/); await expect(s.book(at(day(12), "10:00"))).rejects.toThrow(/TIME_TAKEN/); await expect(s.book(at(day(-1), "10:00"))).rejects.toThrow(/TIME_TAKEN/);
  });
  it("starts at the first free day, and shows seven days from any day asked for", async () => {
    const s = await setup({ notice_hours: 72 }), p = await s.see(); expect(p.from >= day(3)).toBe(true); expect((await s.see(day(-5))).from).toBe(day(0)); expect((await s.see(day(99))).from).toBe(day(10));
    const quiet = await setup({ hours: [{ day: 1, from: "10:00", to: "10:30" }], days_ahead: 1, notice_hours: 300 }); expect(await quiet.see()).toMatchObject({ open: true, from: null, days: [] });
  });
  it("never gives the same time twice, even to people who press at once", async () => {
    const s = await setup(), d = day(3); const r = await Promise.allSettled(Array.from({ length: 6 }, () => s.book(at(d, "11:00")))); expect(r.filter((x) => x.status === "fulfilled").length).toBe(1); expect(await one("select count(*) from appointments where tenant_id=$1", [s.tenant])).toBe(1); expect(await one("select count(*) from leads where tenant_id=$1", [s.tenant])).toBe(1);
  });
  it("shares appointments between the people who take them, and keeps someone with who they know", async () => {
    const s = await setup({}, true), d = day(2); const a = await s.row(await s.book(at(d, "10:00"))), b = await s.row(await s.book(at(d, "10:00"))); expect([a.host_id, b.host_id].sort()).toEqual([...s.hosts].sort()); await expect(s.book(at(d, "10:00"))).rejects.toThrow(/TIME_TAKEN/);
    await lead(s, "9840077001", {}, s.hosts[1]); for (const t of ["10:30", "11:00"]) expect((await s.row(await s.book(at(d, t), { phone: "9840077001" }))).host_id).toBe(s.hosts[1]);
  });
  it("makes a lead, or finds the one that's there, and moves it forward only", async () => {
    const c = await setup(), stages = await sql("select id, name from lead_stages where tenant_id=$1 order by sort_order", [c.tenant]), target = stages.find((x) => x.name === "Appointment scheduled")!.id, later = stages.find((x) => x.name === "Negotiation")!.id; await c.save({ stage: target }, c.hosts, c.page);
    const v = await c.row(await c.book(at(day(2), "10:00"), { phone: "9840077002", email: `ravi-${RUN}@person.example` }, "East-facing please")); let l = (await sql("select * from leads where id=$1", [v.lead_id]))[0]!; expect(l).toMatchObject({ source: "form", consent: "granted", campaign: "diwali", assigned_to: c.owner.id, stage_id: target });
    expect((await sql("select kind, body, meta->>'event' e from lead_activities where lead_id=$1 order by id", [l.id])).map((x) => [x.kind, x.body, x.e])).toEqual([["created", "", null], ["appointment", "East-facing please", "booked"], ["stage", "", null]]);
    await sql("update leads set stage_id=$2, consent='declined' where id=$1", [l.id, later]); const again = await c.row(await c.book(at(day(2), "11:00"), { phone: "+91 98400 77002", name: "R Kumar" })); expect(again).toMatchObject({ lead_id: l.id, name: "R Kumar" }); l = (await sql("select * from leads where id=$1", [l.id]))[0]!; expect(l).toMatchObject({ stage_id: later, consent: "declined", name: "Ravi" });
    await c.book(at(day(3), "10:00"), { phone: "9840077002" }); await expect(c.book(at(day(4), "10:00"), { phone: "9840077002" })).rejects.toThrow(/TOO_MANY_BOOKINGS/);
  });
  it("leaves out days off and people who can't take leads any more", async () => {
    const s = await setup({}, true), d = day(2), seller = s.hosts[1]!; const off = (who: string, u: string | null, n: number) => as(who, (q) => q("select add_days_off($1,$2,$3,$3,'Holiday') n", [s.tenant, u, day(n)])).then((r) => r[0]!.n);
    await s.book(at(d, "10:00")); expect(await off(s.owner.id, null, 2)).toBe(1); expect(times(await s.see(), d)).toEqual([]); await off(seller, seller, 3); await expect(off(seller, null, 4)).rejects.toThrow(/FORBIDDEN/); await expect(off(seller, s.owner.id, 4)).rejects.toThrow(/FORBIDDEN/);
    await s.book(at(day(3), "10:00")); await expect(s.book(at(day(3), "10:00"))).rejects.toThrow(/TIME_TAKEN/); await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [s.tenant, seller]); await s.book(at(day(4), "10:00")); await expect(s.book(at(day(4), "10:00"))).rejects.toThrow(/TIME_TAKEN/);
    const id = await one("select id from booking_days_off where tenant_id=$1 and user_id is null", [s.tenant]); await as(s.owner.id, (q) => q("select delete_days_off($1)", [id])); expect(times(await s.see(), d).length).toBe(3 + 1 - 0 - (times(await s.see(), d).includes(at(d, "10:00")) ? 0 : 1));
  });
  it("closes with its switch, its brand, the plan or the month's leads, and asks for consent", async () => {
    const s = await setup(); await expect(one("select book_appointment($1,$2,'{\"name\":\"x\",\"phone\":\"9840012345\"}','','','{}')", [s.token, at(day(2), "10:00")])).rejects.toThrow(/CONSENT_REQUIRED/); expect(await one("select get_booking_page('nope',null,null)")).toBeNull();
    const shut = async () => { expect((await s.see()).open).toBe(false); await expect(s.book(at(day(2), "10:00"))).rejects.toThrow(/BOOKING_CLOSED/); };
    await s.save({ open: false }, s.hosts, s.page); await shut(); await s.save({}, s.hosts, s.page); expect((await s.see()).open).toBe(true); await sql("update tenants set status='suspended' where id=$1", [s.tenant]); await shut(); await sql("update tenants set status='active' where id=$1", [s.tenant]); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, is_unlimited, reason) values ($1,'leads',true,0,false,'Test')", [s.tenant]); await shut();
  });
  it("is set up only by people who manage leads, with hours that make sense", async () => {
    const s = await setup({}, true); await expect(s.save({}, s.hosts, null, s.hosts[1]!)).rejects.toThrow(/FORBIDDEN/); await expect(s.save({}, [])).rejects.toThrow(/BOOKING_HOSTS/); await expect(s.save({}, [(await company("growth")).owner.id])).rejects.toThrow(/INVALID_ASSIGNEE/); await expect(s.save({ place: " " })).rejects.toThrow(/BOOKING_PLACE/); await expect(s.save({ minutes: "x" })).rejects.toThrow(/INVALID_BOOKING_PAGE/);
    for (const hours of [[], [{ day: 8, from: "10:00", to: "12:00" }], [{ day: 1, from: "12:00", to: "10:00" }], [{ day: 1, from: "10:00", to: "10:10" }], [{ day: 1, from: "10:00", to: "12:00" }, { day: 1, from: "11:30", to: "13:00" }], [{ day: 1, from: "23:40", to: "23:59" }], "x"]) await expect(s.save({ hours }), JSON.stringify(hours)).rejects.toThrow(/BOOKING_HOURS/);
    const t = await s.book(at(day(2), "10:00")); await as(s.owner.id, (q) => q("select delete_booking_page($1)", [s.page])); expect((await s.row(t)).page_id).toBeNull(); expect(await one("select get_visit($1)", [t])).toMatchObject({ page: null, can_cancel: true });
  });
});

describe("the customer's own link", () => {
  it("shows the appointment without saying whose it is, moves it and cancels it", async () => {
    const s = await setup(), d = day(2), t = await s.book(at(d, "10:00"), { email: `ravi-${RUN}@person.example` }); const v = (await one("select get_visit($1)", [t])) as Row; expect(v).toMatchObject({ status: "booked", place: "12 Anna Salai", page: s.token, can_cancel: true, email: true }); expect(JSON.stringify(v)).not.toMatch(/Ravi|ravi@/);
    expect(times(await s.see(null, t), d)).toContain(at(d, "10:00")); const change = (start: string | null, why = "") => sql("select change_visit($1,$2,$3)", [t, start, why]); await change(at(d, "10:30")); expect((await s.row(t)).starts_at.toISOString()).toBe(at(d, "10:30")); await s.book(at(d, "10:00")); await expect(change(at(d, "10:00"))).rejects.toThrow(/TIME_TAKEN/);
    await change(null, "Can't come"); expect(await s.row(t)).toMatchObject({ status: "cancelled", cancelled_by: "customer", cancel_reason: "Can't come" }); await expect(change(at(d, "11:00"))).rejects.toThrow(/VISIT_CLOSED/); expect(times(await s.see(), d)).toContain(at(d, "10:30"));
    expect((await sql(`select template from email_outbox where recipient='ravi-${RUN}@person.example' and payload->>'visit'=$1 order by created_at`, [t])).map((x) => x.template).sort()).toEqual(["booking_booked", "booking_cancelled", "booking_moved"]); expect((await sql("select event from notifications where tenant_id=$1 and kind='visit' order by id", [s.tenant])).map((x) => x.event)).toEqual(["visit_booked", "visit_moved", "visit_booked", "visit_cancelled"]);
  });
  it("can't change what has begun", async () => { const s = await setup(), t = await s.book(at(day(2), "10:00")); await sql("update appointments set starts_at=now()-interval '5 minutes', ends_at=now()+interval '25 minutes' where token=$1", [t]); await expect(sql("select change_visit($1,null,'')", [t])).rejects.toThrow(/VISIT_CLOSED/); await expect(sql("select change_visit('nope',null,'')")).rejects.toThrow(/NOT_FOUND/); });
});

describe("the team's side", () => {
  it("makes, moves and cancels appointments without booking anyone twice", async () => {
    const s = await setup({}, true), l = await lead(s, "9840077010", { email: `meena-${RUN}@person.example` }), seller = s.hosts[1]!, when = at(day(1), "15:00"); const id = await visit(s.owner.id, l, when, seller, true);
    await expect(visit(s.owner.id, l, at(day(1), "15:15"), seller)).rejects.toThrow(/HOST_BUSY/); await visit(s.owner.id, l, at(day(1), "15:30"), seller); await expect(visit(s.owner.id, l, at(day(-1), "15:00"), seller)).rejects.toThrow(/INVALID_VISIT_TIME/);
    const move = (who: string, start: string, host: string) => as(who, (q) => q("select move_appointment($1,$2,30,$3)", [id, start, host])); await expect(move(s.owner.id, at(day(1), "15:20"), seller)).rejects.toThrow(/HOST_BUSY/); await move(seller, when, s.owner.id); await move(s.owner.id, at(day(1), "17:00"), seller);
    expect((await sql("select event, user_id from notifications where tenant_id=$1 and kind='visit' and data->>'visit'=$2 order by id", [s.tenant, id])).map((n) => [n.event, n.user_id])).toEqual([["visit_booked", seller], ["visit_given", s.owner.id], ["visit_moved", seller]]);
    await as(s.owner.id, (q) => q("select cancel_appointment($1,'Closed that day')", [id])); expect((await sql(`select template from email_outbox where recipient='meena-${RUN}@person.example'`)).map((x) => x.template).sort()).toEqual(["booking_booked", "booking_cancelled", "booking_moved"]); await expect(move(s.owner.id, at(day(1), "18:00"), seller)).rejects.toThrow(/VISIT_CLOSED/);
  });
  it("tells no customer who asked not to be contacted", async () => { const s = await setup(), l = await lead(s, "9840077011", { email: `no-${RUN}@person.example` }); await sql("update leads set consent='declined' where id=$1", [l]); const id = await visit(s.owner.id, l, at(day(1), "15:00"), s.owner.id, true); expect(await one("select tell_customer from appointments where id=$1", [id])).toBe(false); });
  it("says who came and who didn't, once it's time", async () => {
    const s = await setup(), l = await lead(s, "9840077012"), id = await visit(s.owner.id, l, at(day(1), "15:00"), s.owner.id); const finish = (came: boolean) => as(s.owner.id, (q) => q("select finish_appointment($1,$2,'')", [id, came])); await expect(finish(true)).rejects.toThrow(/VISIT_TOO_EARLY/);
    await sql("update appointments set starts_at=now()-interval '1 hour', ends_at=now()-interval '30 minutes' where id=$1", [id]); await finish(false); expect(await one("select last_contact_at from leads where id=$1", [l])).toBeNull(); await finish(true); expect(await one("select status from appointments where id=$1", [id])).toBe("came"); expect(await one("select last_contact_at from leads where id=$1", [l])).not.toBeNull(); expect(await one("select count(*) from lead_activities where lead_id=$1 and kind='meeting'", [l])).toBe(1);
  });
  it("shows each person what is theirs", async () => {
    const s = await setup({}, true), seller = s.hosts[1]!, third = (await addMember(s.tenant, s.owner.id, "sales_executive")).id, viewer = (await addMember(s.tenant, s.owner.id, "viewer")).id, l = await lead(s, "9840077013"), id = await visit(s.owner.id, l, at(day(1), "15:00"), seller); const sees = (who: string) => as(who, (q) => q("select id, name from appointments where id=$1", [id])).then((r) => r.length);
    expect(await sees(s.owner.id)).toBe(1); expect(await sees(seller)).toBe(1); expect(await as(seller, (q) => q("select id from leads where id=$1", [l]))).toEqual([]); expect(await sees(third)).toBe(0); expect(await sees(viewer)).toBe(0); await expect(as(third, (q) => q("select cancel_appointment($1,'')", [id]))).rejects.toThrow(/NOT_FOUND/);
    await expect(as(seller, (q) => q("select token from appointments"))).rejects.toThrow(/permission denied/); await as(seller, (q) => q("select cancel_appointment($1,'')", [id]));
  });
  it("reminds the customer a day before and the host an hour before, once each", async () => {
    const s = await setup(), t = await s.book(at(day(5), "10:00"), { email: `soon-${RUN}@person.example` }), last = await s.book(at(day(5), "11:00"), { email: `late-${RUN}@person.example` }); const near = (token: string, hours: number, set: number) => sql("update appointments set starts_at=now()+make_interval(mins=>$2), ends_at=now()+make_interval(mins=>$2+30), set_at=now()-make_interval(hours=>$3) where token=$1", [token, hours * 60, set]);
    await near(t, 20, 48); await near(last, 20, 1); await one("select run_appointment_reminders()"); await one("select run_appointment_reminders()"); const mails = (e: string) => one("select count(*) from email_outbox where recipient=$1 and template='booking_reminder'", [e]); expect(await mails(`soon-${RUN}@person.example`)).toBe(1); expect(await mails(`late-${RUN}@person.example`)).toBe(0);
    await near(t, 0.5, 48); await one("select run_appointment_reminders()"); await one("select run_appointment_reminders()"); expect(await one("select count(*) from notifications where tenant_id=$1 and event='visit_soon'", [s.tenant])).toBe(1);
  });
  it("starts automations", async () => {
    const s = await setup(), on = async (trigger: string, text: string) => { const id = (await as(s.owner.id, (q) => q("select save_automation($1,null,null,$2,null,$3,'{}',$4) id", [s.tenant, text, trigger, JSON.stringify([{ type: "note", text }])])))[0]!.id; await as(s.owner.id, (q) => q("select turn_on_automation($1,1)", [id])); }; await on("visit_booked", "Booked it"); await on("visit_missed", "Missed it"); await on("visit_came", "Came");
    const t = await s.book(at(day(2), "10:00")), v = await s.row(t), notes = async () => (await sql("select body from lead_activities where lead_id=$1 and kind='note' order by id", [v.lead_id])).map((x) => x.body); expect(await notes()).toEqual(["Booked it"]);
    await sql("update appointments set starts_at=now()-interval '1 hour', ends_at=now() where id=$1", [v.id]); await as(s.owner.id, (q) => q("select finish_appointment($1,false,'')", [v.id])); expect(await notes()).toEqual(["Booked it", "Missed it"]); await as(s.owner.id, (q) => q("select log_lead_activity($1,'meeting','By hand',false)", [v.lead_id])); expect(await notes()).toEqual(["Booked it", "Missed it"]);
  });
  it("goes with the lead when it is deleted, and so do its emails", async () => { const s = await setup(), v = await s.row(await s.book(at(day(2), "10:00"), { email: `gone-${RUN}@person.example` })); await as(s.owner.id, (q) => q("select delete_lead($1)", [v.lead_id])); expect(await one("select count(*) from appointments where id=$1", [v.id])).toBe(0); expect(await one(`select count(*) from email_outbox where recipient='gone-${RUN}@person.example'`)).toBe(0); });
});
