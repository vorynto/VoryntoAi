import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addBrand, as, company, one, pool, sql, staff } from "./helpers";
afterAll(() => pool.end());
const call = (user: string | null, f: string, p: unknown[] = []) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
async function live() {
  const c = await company("professional"), brand = await addBrand(c.owner.id, c.tenant), slug = `r-${randomUUID()}`;
  const id = await call(c.owner.id, "create_landing_page($1,$2,'Offer',$3,$4)", [c.tenant, brand, slug, JSON.stringify({ sections: [{ type: "hero", heading: "Offer" }] })]) as string; await call(c.owner.id, "publish_landing_page($1,1,false)", [id]); return { ...c, user: c.owner.id, slug, id };
}
const report = (slug: string, why = "scam", text = "They asked me to pay first", mail = "") => one("select report_landing_page($1,$2,$3,$4)", [slug, why, text, mail]);
describe("reporting a landing page", () => {
  it("reaches staff, tells them once a day, and stays hidden from the company", async () => {
    const p = await live(), s = await staff("support_executive"); expect(await report(p.slug, "scam", "They asked me to pay first", " Asha@Example.test ")).toBe(true); expect(await report(p.slug, "pretends")).toBe(true);
    await expect(report(p.slug, "scam", " short ")).rejects.toThrow(/REPORT_DETAILS/); await expect(report(p.slug, "nonsense")).rejects.toThrow(/check constraint/); expect(await report("not-a-page")).toBe(false);
    expect(await one("select count(*) from email_outbox where template='page_reported' and payload->>'address'=$1 and recipient=(select email from profiles where id=$2)", [p.slug, s.id])).toBe(1);
    const row = ((await call(s.id, "page_report_queue()")) as { address: string; open: number; reports: { email: string | null }[] }[]).find((x) => x.address === p.slug)!; expect(row.open).toBe(2); expect(row.reports.map((r) => r.email)).toEqual([null, "asha@example.test"]);
    expect(await as(p.user, (q) => q("select * from page_reports"))).toEqual([]); for (const u of [p.user, (await staff("finance_admin")).id]) { await expect(call(u, "page_report_queue()")).rejects.toThrow(/FORBIDDEN/); await expect(call(u, "review_landing_page($1,'take_down','A long enough reason')", [p.id])).rejects.toThrow(/FORBIDDEN/); }
    await expect(as(p.user, (q) => q("select report_landing_page($1,'scam','A long enough text','')", [p.slug]))).rejects.toThrow(/permission denied/);
    await sql("insert into page_reports (tenant_id, page_id, reason, details) select $1,$2,'other','filling the list up' from generate_series(1,48)", [p.tenant, p.id]); expect(await report(p.slug)).toBe(true); expect(await one("select count(*) from page_reports where page_id=$1", [p.id])).toBe(50);
  });
  it("takes a page down at once, keeps it down, and lets it back", async () => {
    const p = await live(), s = await staff("platform_admin"), review = (what: string, why = "It copies a bank’s page") => call(s.id, "review_landing_page($1,$2,$3)", [p.id, what, why]); await report(p.slug);
    await expect(review("take_down", "no")).rejects.toThrow(/REASON_REQUIRED/); await expect(review("explode")).rejects.toThrow(/INVALID_INPUT/); await review("keep", "Nothing wrong with this page"); expect(await one("select status from page_reports where page_id=$1", [p.id])).toBe("kept"); expect((await one("select get_landing_page($1)", [p.slug])).live).toBe(true);
    await report(p.slug); await review("take_down"); expect(await one("select get_landing_page($1)", [p.slug])).toEqual({ live: false }); expect(await report(p.slug)).toBe(false);
    for (const f of ["publish_landing_page($1,1,false)", "delete_landing_page($1)"]) await expect(call(p.user, f, [p.id])).rejects.toThrow(/PAGE_TAKEN_DOWN/); await call(p.user, "unpublish_landing_page($1)", [p.id]); await expect(call(p.user, "publish_landing_page($1,1,false)", [p.id])).rejects.toThrow(/PAGE_TAKEN_DOWN/);
    await expect(as(p.user, (q) => q("update landing_pages set blocked_at=null where id=$1", [p.id]))).rejects.toThrow(/permission denied/); expect((await as(p.user, (q) => q("select blocked_note n from landing_pages where id=$1", [p.id])))[0]!.n).toContain("bank");
    expect(await one("select count(*) from notifications where tenant_id=$1 and event='page_taken_down'", [p.tenant])).toBe(1); expect(await one("select count(*) from audit_logs where tenant_id=$1 and action='landing_page.taken_down' and actor_type='platform_staff'", [p.tenant])).toBe(1);
    await review("allow", "They changed the page"); await call(p.user, "publish_landing_page($1,1,false)", [p.id]); expect((await one("select get_landing_page($1)", [p.slug])).live).toBe(true);
  });
});
describe("errors on the website", () => {
  it("are counted together, without anything about the person, for the right staff", async () => {
    const mark = `Broken ${randomUUID().slice(0, 8).replace(/\d/g, (d) => "ghijklmnop"[+d]!)}`, add = (extra: string) => sql("select record_site_error('server','/app/[slug]',$1,'d1','abc')", [`${mark} ${extra}`]); await add("for asha@example.test on +91 98400 12345, id 11111111-1111-4111-8111-111111111111 at https://x.test/a?token=1"); await add("for ravi@example.test on +91 98400 99999, id 22222222-2222-4222-8222-222222222222 at https://x.test/b?token=2");
    const s = await staff("ai_infra_admin"), list = async () => ((await call(s.id, "admin_site_errors()")) as { message: string; times: number; fingerprint: string }[]).filter((e) => e.message.startsWith(mark)); const [e, ...more] = await list(); expect(more).toEqual([]); expect(e!.times).toBe(2); expect(e!.message).toBe(`${mark} for [email] on [number], id [id] at [address]`);
    await call(s.id, "admin_fix_site_error($1)", [e!.fingerprint]); expect(await list()).toEqual([]); await add("for asha@example.test on +91 98400 12345, id 11111111-1111-4111-8111-111111111111 at https://x.test/a"); expect((await list())[0]!.times).toBe(3);
    for (const u of [(await company()).owner.id, (await staff("finance_admin")).id]) await expect(call(u, "admin_site_errors()")).rejects.toThrow(/FORBIDDEN/); await expect(as(null, (q) => q("select record_site_error('server','/','x','','')"))).rejects.toThrow(/permission denied/);
  });
});
