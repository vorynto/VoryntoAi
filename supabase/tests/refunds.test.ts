import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { as, company, one, order, pay, pool, sql, staff, type Row } from "./helpers";
afterAll(() => pool.end());
const payment = (o: Row) => one("select id from payments where order_id=$1 and status='captured'", [o.id]), ref = (id: string) => one("select provider_payment_id from payments where id=$1", [id]);
const want = (user: string, p: string, amount: number, id = randomUUID(), reason = "Asked to cancel") => as(user, (q) => q("select admin_request_refund($1,$2,$3,$4) id", [id, p, amount, reason])).then((r) => r[0]!.id as string);
const say = async (p: string, r: string | null, amount: number, status = "done", gateway = `rf_${randomUUID()}`, why: string | null = null) => one("select record_refund('sandbox',$1,$2,$3,$4,'INR',$5,$6)", [await ref(p), gateway, r, amount, status, why]);
describe("refunds", () => {
  it("are asked for by finance staff only, with a reason, and never for more than was paid", async () => {
    const f = await staff("finance_admin"), { owner, order: o } = await company(), p = await payment(o), id = randomUUID();
    for (const u of [owner.id, (await staff("support_executive")).id, (await staff("platform_admin")).id]) await expect(want(u, p, 100)).rejects.toThrow(/FORBIDDEN/); await expect(want(f.id, p, 100, randomUUID(), " ")).rejects.toThrow(/REASON_REQUIRED/);
    for (const n of [0, -5, o.total_minor + 1]) await expect(want(f.id, p, n)).rejects.toThrow(/REFUND_TOO_MUCH/); expect(await want(f.id, p, o.total_minor - 100, id)).toBe(id); expect(await want(f.id, p, o.total_minor - 100, id)).toBe(id); await expect(want(f.id, p, 101)).rejects.toThrow(/REFUND_TOO_MUCH/);
    await say(p, id, o.total_minor - 100, "failed", `rf_${randomUUID()}`, "Too old"); expect(await one("select failure from refunds where id=$1", [id])).toBe("Too old"); await want(f.id, p, o.total_minor); expect(await one("select count(*) from credit_notes where refund_id=$1", [id])).toBe(0);
    await expect(Promise.all([want(f.id, p, 1), want(f.id, p, 1)])).rejects.toThrow(/REFUND_TOO_MUCH/);
  });
  it("finish only when the gateway says so, once, with credit notes that add up to the invoice", async () => {
    const f = await staff(), { owner, tenant, order: o } = await company(), p = await payment(o), part = Math.floor(o.total_minor / 3), a = await want(f.id, p, part); expect(await one("select status from refunds where id=$1", [a])).toBe("requested");
    expect(await say(p, a, part, "processing", "rf_a" + a)).toBe("recorded"); expect(await one("select count(*) from credit_notes where refund_id=$1", [a])).toBe(0); expect(await say(p, a, part + 1, "done", "rf_a" + a)).toBe("amount_mismatch"); expect(await say(p, null, part, "done", "rf_a" + a)).toBe("recorded"); expect(await say(p, a, part, "done", "rf_a" + a)).toBe("already_recorded");
    for (const n of [part, o.total_minor - 2 * part]) await say(p, await want(f.id, p, n), n);
    const inv = (await sql("select * from invoices where order_id=$1", [o.id]))[0]!, notes = await as(owner.id, (q) => q("select * from credit_notes where tenant_id=$1 order by number", [tenant])); expect(notes).toHaveLength(3); const sum = (k: string) => notes.reduce((n, r) => n + r[k], 0);
    expect([sum("total_minor"), sum("tax_minor"), sum("taxable_minor")]).toEqual([inv.total_minor, inv.tax_minor, inv.total_minor - inv.tax_minor]); for (const n of notes) { expect(n.number).toMatch(/^CN\/\d{4}\/\d{5}$/); expect(n.tax_breakdown.cgst_minor).toBe(n.tax_breakdown.sgst_minor); expect(n.tax_breakdown.cgst_minor * 2).toBe(n.tax_minor); }
    await expect(sql("update credit_notes set total_minor=1 where refund_id=$1", [a])).rejects.toThrow(/IMMUTABLE/); expect(await one("select count(*) from email_outbox where dedupe_key=$1", [`refund:${a}`])).toBe(1); expect(await as(owner.id, (q) => q("select * from refunds"))).toEqual([]);
  });
  it("cover a double charge without a credit note, and one made at the gateway", async () => {
    const f = await staff(), { owner, order: o } = await company(); await pay(o); const twice = await one("select id from payments where order_id=$1 and status='duplicate'", [o.id]), r = await want(f.id, twice, o.total_minor); await say(twice, r, o.total_minor); expect(await one("select count(*) from credit_notes where refund_id=$1", [r])).toBe(0);
    const p = await payment(o); expect(await say(p, null, o.total_minor, "done", "rf_dash" + p)).toBe("recorded"); expect(await one("select count(*) from credit_notes c join refunds r on r.id=c.refund_id where r.payment_id=$1", [p])).toBe(1); expect(await one("select record_refund('sandbox','nobody','x',null,1,'INR','done')")).toBe("unknown_payment");
    await expect(as(owner.id, (q) => q("select record_refund('sandbox','x','x',null,1,'INR','done')"))).rejects.toThrow(/permission denied/); const open = await order(owner.id); expect(open.id).toBeTruthy();
  });
});
