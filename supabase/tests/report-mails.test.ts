import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
const mails = (to: string) => sql("select payload from email_outbox where template='report_ready' and recipient=$1 order by created_at", [to]).then((r) => r.map((x) => x.payload));
const due = (id: string) => sql("update report_mails set next_at = now() - interval '1 minute' where id=$1", [id]);
async function firm() { const c = await company("growth"); const user = c.owner.id, [one, two] = [await addBrand(user, c.tenant), await addBrand(user, c.tenant)]; return { ...c, user, one, two, manager: await addMember(c.tenant, user, "marketing_manager", [one]) }; }
const save = (s: { user: string; tenant: string }, readers: string[], o: { every?: string; brand?: string | null; id?: string; day?: number; hour?: number } = {}) => call(s.user, "save_report_mail($1,$2,$3,$4,$5,$6,$7)", [s.tenant, o.id ?? null, o.brand ?? null, o.every ?? "week", o.day ?? 1, o.hour ?? 9, readers]) as Promise<string>;

describe("reports by email", () => {
  it("picks the next time in India", async () => {
    const next = (every: string, day: number, hour: number, after: string) => one("select to_char(app.next_report_time($1,$2,$3,$4::timestamptz) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI')", [every, day, hour, after]);
    expect(await next("week", 1, 9, "2027-01-04T03:29:00Z")).toBe("2027-01-04 09:00"); expect(await next("week", 1, 9, "2027-01-04T03:30:00Z")).toBe("2027-01-11 09:00"); expect(await next("week", 7, 9, "2027-01-04T12:00:00Z")).toBe("2027-01-10 09:00");
    expect(await next("month", 3, 8, "2027-01-31T20:00:00Z")).toBe("2027-02-01 08:00"); expect(await next("month", 3, 8, "2027-02-01T04:00:00Z")).toBe("2027-03-01 08:00");
  });
  it("sends each person once, with only the brands they may see", async () => {
    const s = await firm(); const id = await save(s, [s.user, s.manager.id]); expect(await one("select next_at > now() from report_mails where id=$1", [id])).toBe(true);
    const day = await one("select (date_trunc('week', now() at time zone 'Asia/Kolkata')::date - 3)::text");
    for (const [brand, name, phone] of [[s.one, "A", "9840011101"], [s.two, "B", "9840011102"]]) { const l = await call(s.user, "create_lead($1,$2,$3,'phone','unknown','',null)", [s.tenant, brand, JSON.stringify({ name, phone })]); await sql("update leads set created_at=($2::date + time '12:00') at time zone 'Asia/Kolkata' where id=$1", [l.id, day]); }
    await due(id); await Promise.all([one("select run_report_mails()"), one("select run_report_mails()")]); await due(id); await one("select run_report_mails()");
    const [boss, manager] = [await mails(s.owner.email), await mails(s.manager.email)]; expect(boss).toHaveLength(1); expect(manager).toHaveLength(1); expect(boss[0]).toMatchObject({ now: { leads: 2 }, before: { leads: 0 }, brand: null, every: "week" }); expect(manager[0].now.leads).toBe(1); expect(boss[0].from <= day && day <= boss[0].to).toBe(true);
    expect(await one("select next_at > now() from report_mails where id=$1", [id])).toBe(true);
  });
  it("stops for someone who left, and for a company whose plan ended", async () => {
    const s = await firm(); const id = await save(s, [s.user, s.manager.id], { every: "month", brand: s.one }); await sql("update tenant_memberships set status='disabled' where tenant_id=$1 and user_id=$2", [s.tenant, s.manager.id]); await due(id); await one("select run_report_mails()"); expect(await mails(s.manager.email)).toEqual([]); expect(await mails(s.owner.email)).toHaveLength(1);
    const t = await firm(); const other = await save(t, [t.user]); await sql("update subscriptions set status='expired' where tenant_id=$1", [t.tenant]); await due(other); await one("select run_report_mails()"); expect(await mails(t.owner.email)).toEqual([]);
  });
  it("only goes to people who could open it, set up by people who may share it", async () => {
    const s = await firm(); await expect(save(s, [s.manager.id], { brand: s.two })).rejects.toThrow(/REPORT_READER_CANNOT_SEE/); await expect(save(s, [])).rejects.toThrow(/REPORT_READERS/); await expect(save(s, [s.user], { hour: 3 })).rejects.toThrow(/INVALID_PERIOD/); await expect(save(s, [s.user], { every: "day" })).rejects.toThrow(/INVALID_PERIOD/);
    const writer = await addMember(s.tenant, s.user, "content_writer", null); await expect(save({ ...s, user: writer.id }, [s.user])).rejects.toThrow(/FORBIDDEN/); const id = await save(s, [s.user]); expect(await as(writer.id, (q) => q("select id from report_mails"))).toEqual([]);
    await save(s, [s.user], { id, every: "month" }); expect(await one("select every from report_mails where id=$1", [id])).toBe("month"); await call(s.user, "delete_report_mail($1)", [id]); expect(await one("select count(*) from report_mails where id=$1", [id])).toBe(0);
  });
});
