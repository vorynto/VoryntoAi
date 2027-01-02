import { describe, expect, it, vi } from "vitest";
import { RazorpayProvider } from "./razorpay";
import { SandboxProvider } from "./sandbox";
import { hmac, verifyHmac } from "./signature";

const cfg = { keyId: "rzp_test_x", keySecret: "key-secret", webhookSecret: "hook-secret" };
const entity = { id: "pay_1", order_id: "order_1", amount: 353882, currency: "INR", status: "captured", method: "upi" };
const hook = (event: string, sign = cfg.webhookSecret) => { const body = JSON.stringify({ event, payload: { payment: { entity } } }); return [body, new Headers({ "x-razorpay-signature": hmac(sign, body) })] as const; };
const http = (json: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;

describe("signatures", () => {
  it("accepts only the exact body and secret", () => {
    const s = hmac("k", "body");
    expect(verifyHmac("k", "body", s)).toBe(true);
    for (const [k, b, v] of [["k", "body2", s], ["j", "body", s], ["k", "body", "short"], ["k", "body", null], ["", "body", hmac("", "body")]] as const) expect(verifyHmac(k, b, v)).toBe(false);
  });
});
describe("Razorpay adapter", () => {
  const rp = new RazorpayProvider(cfg);
  it("maps captured and failed payments, and ignores the rest", () => {
    expect(rp.verifyWebhook(...hook("payment.captured"))?.event).toEqual({ type: "captured", providerOrderId: "order_1", paymentId: "pay_1", amountMinor: 353882, currency: "INR", method: "upi" });
    expect(rp.verifyWebhook(...hook("payment.failed"))?.event.type).toBe("failed");
    expect(rp.verifyWebhook(...hook("refund.created"))?.event.type).toBe("ignored");
  });
  const back = { id: "rfnd_1", payment_id: "pay_1", amount: 500, currency: "INR", status: "processed", receipt: "6a1d3a52-1111-4222-8333-444455556666" }, want = { id: back.receipt, paymentId: "pay_1", amountMinor: 500 };
  it("reads refund notices, with our own id only when it is one", () => {
    const send = (r: object) => { const body = JSON.stringify({ event: "refund.processed", payload: { payment: { entity }, refund: { entity: { ...back, ...r } } } }); return rp.verifyWebhook(body, new Headers({ "x-razorpay-signature": hmac(cfg.webhookSecret, body) }))?.event; };
    expect(send({})).toEqual({ type: "refund", paymentId: "pay_1", refundId: "rfnd_1", ours: back.receipt, amountMinor: 500, currency: "INR", status: "done" }); expect(send({ receipt: "typed by hand", status: "pending" })).toMatchObject({ ours: null, status: "processing" });
  });
  it("looks for a refund it already sent before sending one, and tells a refusal from a lost answer", async () => {
    const steps = (...r: [unknown, number?][]) => vi.fn(async () => { const [j, st] = r.shift()!; return new Response(JSON.stringify(j), { status: st ?? 200 }); }), run = (f: ReturnType<typeof steps>) => new RazorpayProvider(cfg, f as unknown as typeof fetch).refund(want);
    const found = steps([{ items: [back] }]); expect(await run(found)).toMatchObject({ refundId: "rfnd_1", status: "done" }); expect(found).toHaveBeenCalledTimes(1);
    const made = steps([{ items: [{ ...back, receipt: null }] }], [back]); expect(await run(made)).toMatchObject({ status: "done" }); expect(JSON.parse((made.mock.calls as unknown as [string, RequestInit][])[1]![1].body as string)).toEqual({ amount: 500, speed: "normal", receipt: back.receipt });
    expect(await run(steps([{ items: [] }], [{ error: { description: "Too old" } }, 400], [{ items: [] }]))).toEqual({ refused: "Too old" }); expect(await run(steps([{ items: [] }], [{}, 400], [{ items: [back] }]))).toMatchObject({ refundId: "rfnd_1" }); await expect(run(steps([{ items: [] }], [{}, 502]))).rejects.toThrow(/502/);
  });
  it("asks for an approval with a limit, and reads the token when it comes back", async () => {
    const calls: [string, RequestInit][] = [], answers: unknown[] = [{ id: "cust_1" }, { id: "order_9" }]; const f = (async (u: string, i: RequestInit) => { calls.push([u, i]); return new Response(JSON.stringify(answers.shift())); }) as unknown as typeof fetch;
    expect(await new RazorpayProvider(cfg, f).startApproval({ mandateId: "m1", name: "Asha", email: "a@example.test", phone: "9840012345", limitMinor: 710000, currency: "INR" })).toEqual({ customer: "cust_1", order: "order_9" });
    expect(JSON.parse(calls[1]![1].body as string)).toMatchObject({ amount: 100, customer_id: "cust_1", receipt: "m1", token: { max_amount: 710000, frequency: "as_presented" } });
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { ...entity, token_id: "token_1", card: { last4: "1234" } } } } }); expect(rp.verifyWebhook(body, new Headers({ "x-razorpay-signature": hmac(cfg.webhookSecret, body) }))?.event).toMatchObject({ token: "token_1", label: "Card ending 1234" });
    const gone = JSON.stringify({ event: "token.cancelled", payload: { token: { entity: { id: "token_1" } } } }); expect(rp.verifyWebhook(gone, new Headers({ "x-razorpay-signature": hmac(cfg.webhookSecret, gone) }))?.event).toEqual({ type: "approval_ended", token: "token_1" });
  });
  it("tells a refused charge from one it can’t be sure about", async () => {
    const o = { providerOrderId: "order_1", amountMinor: 353882, currency: "INR", customer: "cust_1", token: "token_1", email: "a@example.test", phone: "9840012345" };
    expect(await new RazorpayProvider(cfg, http({ error: { description: "Amount exceeds maximum amount allowed" } }, 400)).charge(o)).toEqual({ refused: "Amount exceeds maximum amount allowed" }); await expect(new RazorpayProvider(cfg, http({}, 502)).charge(o)).rejects.toThrow(/502/);
    const steps: [unknown, number][] = [[{ razorpay_payment_id: "pay_1" }, 200], [{}, 500]]; expect(await new RazorpayProvider(cfg, (async () => { const [j, s] = steps.shift()!; return new Response(JSON.stringify(j), { status: s }); }) as unknown as typeof fetch).charge(o)).toEqual({ type: "ignored" }); // the webhook will say
    const look = (items: unknown[]) => new RazorpayProvider(cfg, http({ items })).check("order_1"); expect(await look([])).toBe("nothing"); expect(await look([{ ...entity, status: "created" }])).toBe("waiting"); expect(await look([{ ...entity, status: "failed" }, entity])).toMatchObject({ type: "captured" }); expect(await look([{ ...entity, status: "failed", error_description: "Low balance" }])).toMatchObject({ type: "failed", reason: "Low balance" });
  });
  it("rejects a wrong secret and survives malformed JSON", () => {
    expect(rp.verifyWebhook(...hook("payment.captured", "other"))).toBeNull();
    expect(rp.verifyWebhook("{", new Headers({ "x-razorpay-signature": hmac(cfg.webhookSecret, "{") }))).toBeNull();
  });
  it("gives redeliveries of the same body the same event id", () => {
    expect(rp.verifyWebhook(...hook("payment.captured"))!.eventId).toBe(rp.verifyWebhook(...hook("payment.captured"))!.eventId);
  });
  it("asks Razorpay before trusting the browser", async () => {
    const o = { providerOrderId: "order_1", paymentId: "pay_1", signature: hmac(cfg.keySecret, "order_1|pay_1") };
    expect(await new RazorpayProvider(cfg, http(entity)).confirmCheckout(o)).toMatchObject({ type: "captured", amountMinor: 353882 });
    expect(await new RazorpayProvider(cfg, http({ ...entity, status: "authorized" })).confirmCheckout(o)).toEqual({ type: "ignored" });
    expect(await new RazorpayProvider(cfg, http({ ...entity, order_id: "order_2" })).confirmCheckout(o)).toBeNull();
    const f = http(entity);
    expect(await new RazorpayProvider(cfg, f).confirmCheckout({ ...o, signature: "forged" })).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("does not leak credentials in errors", async () => {
    await expect(new RazorpayProvider(cfg, http({}, 401)).createOrder({ orderId: "1", amountMinor: 1, currency: "INR" })).rejects.toThrow(/^Razorpay orders returned 401$/);
  });
});
it("sandbox round-trips through its own signature check", () => {
  const s = new SandboxProvider("s".repeat(32)); const e = { type: "captured", providerOrderId: "o", paymentId: "p", amountMinor: 1, currency: "INR" } as const;
  const w = s.signedWebhook(e);
  expect(s.verifyWebhook(w.body, w.headers)?.event).toEqual(e);
  expect(s.verifyWebhook(w.body + " ", w.headers)).toBeNull();
});
