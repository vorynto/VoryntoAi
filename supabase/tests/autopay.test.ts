import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addMember, as, company, newUser, one, order, pay, pool, provision, sql, type Row } from "./helpers";
afterAll(() => pool.end());
const sub = async (t: string) => (await sql("select * from subscriptions where tenant_id=$1", [t]))[0]!;
const ends = (t: string, when: string) => sql("update subscriptions set current_period_start=now()-interval '29 days', current_period_end=now()+$2::interval where tenant_id=$1", [t, when]);
const begin = (user: string, tenant: string, phone = "98400 12345") => sql("select * from begin_autopay($1,$2,'sandbox',$3)", [user, tenant, phone]).then((r) => r[0]!);
const approve = (o: string, amount = 100, token: string | null = `tok_${randomUUID()}`, p = `pay_${randomUUID()}`) => one("select record_autopay_approval('sandbox',$1,$2,$3,$4,'Test card')", [o, p, amount, token]);
async function on(when = "2 days", plan = "starter") { const c = await company(plan); await ends(c.tenant, when); const m = await begin(c.owner.id, c.tenant), o = `ap_${m.id}`; await sql("select attach_autopay_order($1,'cust',$2)", [m.id, o]); expect(await approve(o)).toBe("recorded"); return { ...c, mandate: m.id as string, approval: o }; }
const run = () => one("select run_autopay('sandbox')") as Promise<Row[]>;
const charges = (t: string) => sql("select c.*, o.status order_status, o.provider_order_id, o.total_minor from autopay_charges c left join orders o on o.id=c.order_id where c.tenant_id=$1 order by c.created_at", [t]);
/** Plans the charge, tells the gateway, and moves the clock to its time. */
async function due(t: string) { await run(); const c = (await charges(t)).at(-1)!; await sql("select autopay_announced($1,$2,$3)", [c.id, `or_${c.order_id}`, c.charge_after]); await sql("update autopay_charges set charge_after=now()-interval '1 minute' where id=$1", [c.id]); return { ...c, provider_order_id: `or_${c.order_id}` } as Row; }
const claim = (c: Row) => one("select claim_autopay($1)", [c.id]);
const mails = (t: string, template: string) => one("select count(*) from email_outbox where template=$2 and payload->>'slug'=(select slug from tenants where id=$1)", [t, template]);

describe("automatic renewals", () => {
  it("are turned on only by someone who can pay, on a paid plan, with terms worked out here", async () => {
    const { owner, tenant, order: o } = await company(); const viewer = await addMember(tenant, owner.id, "viewer");
    await expect(begin(viewer.id, tenant)).rejects.toThrow(/FORBIDDEN/); await expect(begin((await newUser()).id, tenant)).rejects.toThrow(/FORBIDDEN/); await expect(begin(owner.id, tenant, "12")).rejects.toThrow(/AUTOPAY_PHONE/);
    const offer = (await as(owner.id, (q) => q("select autopay_offer($1) x", [tenant])))[0]!.x; expect(offer.total_minor).toBe(o.total_minor); expect(offer.limit_minor).toBeGreaterThanOrEqual(2 * o.total_minor); expect(offer.limit_minor).toBeLessThanOrEqual(1500000); expect(offer.billing).toBeUndefined();
    await expect(as(viewer.id, (q) => q("select autopay_offer($1)", [tenant]))).rejects.toThrow(/FORBIDDEN/); await expect(as(owner.id, (q) => q("select begin_autopay($1,$2,'sandbox','9840012345')", [owner.id, tenant]))).rejects.toThrow(/permission denied/);
    const m = await begin(owner.id, tenant); expect((await begin(owner.id, tenant)).id).toBe(m.id); await sql("select attach_autopay_order($1,'cust',$2)", [m.id, `x_${m.id}`]); expect(await approve(`x_${m.id}`, 100, "tok_x" + m.id, "p_x" + m.id)).toBe("recorded"); expect(await approve(`x_${m.id}`, 100, "tok_x" + m.id, "p_x" + m.id)).toBe("already_recorded");
    await expect(begin(owner.id, tenant)).rejects.toThrow(/AUTOPAY_ALREADY_ON/); expect(await approve("nobody")).toBe("unknown_order"); expect(await mails(tenant, "autopay_on")).toBe(1);
    await expect(as(owner.id, (q) => q("select token_ref from autopay_mandates where tenant_id=$1", [tenant]))).rejects.toThrow(/permission denied/); expect((await as(owner.id, (q) => q("select id, label from autopay_mandates where tenant_id=$1", [tenant])))[0]!.label).toBe("Test card");
    const back = (await run()).filter((x) => x.mandate === m.id); expect(back).toMatchObject([{ do: "return", amount: 100 }]); await sql("select autopay_tidied($1,'return')", [m.id]); expect((await run()).filter((x) => x.mandate === m.id)).toEqual([]); // nothing is due yet
    expect(await charges(tenant)).toEqual([]);
  });
  it("don’t start from a wrong amount or a missing approval, and the rupee still goes back", async () => {
    for (const [amount, token] of [[99, "tok_bad"], [100, null]] as const) { const { owner, tenant } = await company(), m = await begin(owner.id, tenant); await sql("select attach_autopay_order($1,'cust',$2)", [m.id, `w_${m.id}`]); expect(await approve(`w_${m.id}`, amount, token && token + m.id)).toBe("not_usable"); expect((await run()).some((x) => x.mandate === m.id && x.do === "return")).toBe(true); expect(await one("select app.autopay_on($1)", [tenant])).toBe(false); }
    const { owner, tenant } = await company(); await as(owner.id, (q) => q("select set_cancel_at_period_end($1,true)", [tenant])); await expect(begin(owner.id, tenant)).rejects.toThrow(/AUTOPAY_NOT_NOW/);
  });
  it("tell people first, charge once, and add exactly one period", async () => {
    const { tenant } = await on(), before = await sub(tenant); const jobs = (await run()).filter((x) => x.charge); await run(); const [c] = await charges(tenant); expect(await charges(tenant)).toHaveLength(1); expect(jobs.find((x) => x.charge === c!.id)).toMatchObject({ do: "announce", amount: c!.total_minor });
    expect(new Date(c!.charge_after).getTime()).toBeGreaterThan(Date.now() + 24 * 3600e3); expect(await mails(tenant, "autopay_soon")).toBe(1); expect(await claim(c!)).toBe(false); // too soon, and the gateway hasn't been told
    const d = await due(tenant); expect((await run()).find((x) => x.charge === d.id)).toMatchObject({ do: "collect" });
    expect((await Promise.all([claim(d), claim(d), claim(d)])).filter(Boolean)).toHaveLength(1); await expect(order((await sql("select created_by u from tenants where id=$1", [tenant]))[0]!.u, { tenant, kind: "renewal" })).rejects.toThrow(/AUTOPAY_RUNNING/);
    await pay({ ...d, total_minor: d.total_minor }); await provision({ id: d.order_id }); expect((await charges(tenant))[0]!.status).toBe("paid"); const after = await sub(tenant); expect(after.status).toBe("active");
    expect(after.current_period_end.getTime()).toBe(await one("select ($1::timestamptz + interval '1 month')", [before.current_period_end]).then((x: Date) => x.getTime())); expect(await one("select count(*) from invoices where order_id=$1", [d.order_id])).toBe(1); await run(); expect(await charges(tenant)).toHaveLength(1);
  });
  it("stop quietly when the customer already paid, cancelled, or changed what they have", async () => {
    const paid = await on(), c1 = await due(paid.tenant); const o = await order(paid.owner.id, { tenant: paid.tenant, kind: "renewal" }); await pay(o); await provision(o); expect(await claim(c1)).toBe(false); expect((await charges(paid.tenant))[0]!).toMatchObject({ status: "cancelled", order_status: "expired" });
    const left = await on(), c2 = await due(left.tenant); await as(left.owner.id, (q) => q("select set_cancel_at_period_end($1,true)", [left.tenant])); expect(await claim(c2)).toBe(false); await run(); expect(await charges(left.tenant)).toHaveLength(1);
    const more = await on(), c3 = await due(more.tenant); await sql("update subscriptions set amount_minor=amount_minor+100 where tenant_id=$1", [more.tenant]); expect(await claim(c3)).toBe(false); await run(); const again = await charges(more.tenant); expect(again).toHaveLength(2); expect(again[1]!.amount_minor).toBeGreaterThan(c3.amount_minor);
  });
  it("try three times at most, a day apart, and say so each time", async () => {
    const { tenant } = await on(); for (const n of [1, 2, 3]) { const c = await due(tenant); expect(await claim(c)).toBe(true); if (n === 1) await sql("select autopay_refused($1,'Not enough balance')", [c.id]); else await one("select record_payment_failure('sandbox',$1,$2,$3,'INR','Declined')", [c.provider_order_id, `f_${c.id}`, c.total_minor]); expect((await charges(tenant)).at(-1)).toMatchObject({ status: "failed" }); expect(await mails(tenant, "autopay_failed")).toBe(n); }
    await run(); expect(await charges(tenant)).toHaveLength(3); expect((await sql("select payload->>'again' a from email_outbox where template='autopay_failed' and dedupe_key like 'autopay-failed:' || $1 || '%'", [(await charges(tenant))[2]!.id]))[0]!.a).toBe("false");
    const o = await order(await one("select created_by from tenants where id=$1", [tenant]), { tenant, kind: "renewal" }); await pay(o); await provision(o); expect((await sub(tenant)).status).toBe("active"); // paying by hand still works
  });
  it("never go above the limit that was approved", async () => {
    const { tenant } = await on(); await sql("update subscriptions set amount_minor=amount_minor*3 where tenant_id=$1", [tenant]); await run(); await run(); expect(await charges(tenant)).toMatchObject([{ status: "skipped", order_id: null }]); expect(await mails(tenant, "autopay_limit")).toBe(1);
  });
  it("wait for the end of the period when a plan change is planned, then charge the new plan", async () => {
    const { owner, tenant } = await on("2 days", "growth"); const v = await one("select current_version_id from plans where code='starter'"); await as(owner.id, (q) => q("select schedule_plan_change($1,$2,'monthly')", [tenant, v])); await run(); const [c] = await charges(tenant), s = await sub(tenant); expect(c!.charge_after.getTime()).toBe(s.current_period_end.getTime());
    await sql("select autopay_announced($1,$2,$3)", [c!.id, `or_${c!.order_id}`, c!.charge_after]); await ends(tenant, "-1 minute"); await sql("update autopay_charges set charge_after=now()-interval '1 minute', period_end=(select current_period_end from subscriptions where tenant_id=$2) where id=$1", [c!.id, tenant]); await one("select run_subscription_lifecycle()"); expect((await sub(tenant)).status).toBe("past_due"); expect(await mails(tenant, "payment_due")).toBe(0);
    expect(await claim(c!)).toBe(true); await pay({ provider_order_id: `or_${c!.order_id}`, total_minor: c!.total_minor } as Row); await provision({ id: c!.order_id }); expect(await sub(tenant)).toMatchObject({ status: "active", plan_version_id: v, scheduled_plan_version_id: null });
    await sql("update subscriptions set current_period_end=now()+interval '40 days' where tenant_id=$1", [tenant]); await expect(order(owner.id, { tenant, kind: "renewal" })).rejects.toThrow(/RENEWAL_TOO_EARLY/); // the usual rule is back for everyone else
  });
  it("can be stopped by the customer, their bank, or the person leaving", async () => {
    const a = await on(), c = await due(a.tenant); await as(a.owner.id, (q) => q("select stop_autopay($1)", [a.tenant])); expect(await claim(c)).toBe(false); expect((await charges(a.tenant))[0]!.status).toBe("cancelled"); expect((await run()).some((x) => x.do === "clear" && x.mandate === a.mandate)).toBe(true); await sql("select autopay_tidied($1,'clear')", [a.mandate]); expect((await run()).some((x) => x.do === "clear" && x.mandate === a.mandate)).toBe(false); expect(await mails(a.tenant, "autopay_stopped")).toBe(1);
    const b = await on(); expect(await one("select end_autopay_token('sandbox',(select token_ref from autopay_mandates where id=$1))", [b.mandate])).toBe("recorded"); expect(await one("select stop_reason from autopay_mandates where id=$1", [b.mandate])).toBe("bank"); await expect(as(a.owner.id, (q) => q("select stop_autopay($1)", [b.tenant]))).rejects.toThrow(/FORBIDDEN/);
    const d = await on(); await sql("update tenant_memberships set is_owner=false, status='disabled' where tenant_id=$1 and user_id=$2", [d.tenant, d.owner.id]); await run(); expect(await one("select stop_reason from autopay_mandates where id=$1", [d.mandate])).toBe("person_left"); expect(await charges(d.tenant)).toEqual([]);
  });
  it("keep an announced order open, and drop the usual renewal reminder", async () => {
    const { tenant } = await on(); const c = await due(tenant); await sql("update orders set created_at=now()-interval '3 days' where id=$1", [c.order_id]); await one("select run_subscription_lifecycle()"); expect((await charges(tenant))[0]!.order_status).toBe("created"); expect(await mails(tenant, "renewal_due")).toBe(0);
  });
});
