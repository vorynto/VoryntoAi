import { createHash } from "node:crypto";
import { z } from "zod";
import { verifyHmac } from "./signature";
import type { Autopay, PaymentEvent, PaymentProvider, RefundAnswer } from "./types";

const payment = z.object({
  id: z.string(), order_id: z.string(), amount: z.number().int(), currency: z.string(), status: z.string(),
  method: z.string().nullish(), error_description: z.string().nullish(), token_id: z.string().nullish(), vpa: z.string().nullish(), card: z.object({ last4: z.string().nullish() }).nullish(),
});
const refund = z.object({ id: z.string(), payment_id: z.string(), amount: z.number().int(), currency: z.string(), status: z.string(), receipt: z.string().nullish() });
const webhook = z.object({ event: z.string(), payload: z.object({ payment: z.object({ entity: payment }).optional(), refund: z.object({ entity: refund }).optional(), token: z.object({ entity: z.object({ id: z.string() }) }).optional() }) });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const report = (r: z.infer<typeof refund>) => ({ paymentId: r.payment_id, refundId: r.id, ours: r.receipt && UUID.test(r.receipt) ? r.receipt : null, amountMinor: r.amount, currency: r.currency, status: r.status === "processed" ? "done" as const : r.status === "failed" ? "failed" as const : "processing" as const });
export type RazorpayPayment = z.infer<typeof payment>;

const toEvent = (event: string, p: RazorpayPayment | undefined): PaymentEvent => {
  if (!p) return { type: "ignored" };
  const base = { providerOrderId: p.order_id, paymentId: p.id, amountMinor: p.amount, currency: p.currency };
  if (event === "payment.captured") return { type: "captured", ...base, method: p.method ?? undefined, ...(p.token_id ? { token: p.token_id, label: p.card?.last4 ? `Card ending ${p.card.last4}` : p.vpa ? `UPI ${p.vpa}` : p.method === "upi" ? "UPI" : "Card" } : {}) };
  if (event === "payment.failed") return { type: "failed", ...base, reason: p.error_description ?? "Payment failed" };
  return { type: "ignored" };
};

class GatewayError extends Error { constructor(message: string, readonly status: number, readonly reason?: string) { super(message); } }

const ENDED = ["token.cancelled", "token.rejected", "token.paused"];
export class RazorpayProvider implements PaymentProvider, Autopay {
  readonly name = "razorpay";
  constructor(private cfg: { keyId: string; keySecret: string; webhookSecret: string }, private http: typeof fetch = fetch) {}

  private async call(path: string, init: RequestInit = {}) {
    const res = await this.http(`https://api.razorpay.com/v1${path}`, {
      ...init,
      headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`${this.cfg.keyId}:${this.cfg.keySecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) throw new GatewayError(`Razorpay ${path.split("/")[1]} returned ${res.status}`, res.status, ((await res.json().catch(() => null)) as { error?: { description?: string } } | null)?.error?.description);
    return res.json() as Promise<unknown>;
  }

  async createOrder(o: { orderId: string; amountMinor: number; currency: string }) {
    const r = await this.call("/orders", { method: "POST", body: JSON.stringify({ amount: o.amountMinor, currency: o.currency, receipt: o.orderId }) });
    return z.object({ id: z.string() }).parse(r).id;
  }

  /** Our refund id goes in "receipt", which Razorpay treats as the key that stops a second refund for the same payment. */
  async refund(o: { id: string; paymentId: string; amountMinor: number }): Promise<RefundAnswer> {
    const at = `/payments/${encodeURIComponent(o.paymentId)}`, sent = async () => z.object({ items: z.array(refund) }).parse(await this.call(`${at}/refunds?count=100`)).items.find((r) => r.receipt === o.id);
    const before = await sent(); if (before) return report(before);
    try { return report(refund.parse(await this.call(`${at}/refund`, { method: "POST", body: JSON.stringify({ amount: o.amountMinor, speed: "normal", receipt: o.id }) }))); }
    catch (e) { if (!(e instanceof GatewayError) || e.status !== 400) throw e; const now = await sent(); return now ? report(now) : { refused: e.reason ?? "The gateway refused this refund." }; }
  }

  /* Recurring payments, written from Razorpay's documentation and never run against Razorpay. Kept off until RAZORPAY_AUTOPAY=on. */
  async startApproval(o: { mandateId: string; name: string; email: string; phone: string; limitMinor: number; currency: string }) {
    const id = z.object({ id: z.string() });
    const customer = id.parse(await this.call("/customers", { method: "POST", body: JSON.stringify({ name: o.name.slice(0, 50), email: o.email, contact: o.phone, fail_existing: "0" }) })).id;
    const order = id.parse(await this.call("/orders", { method: "POST", body: JSON.stringify({ amount: 100, currency: o.currency, customer_id: customer, receipt: o.mandateId, payment_capture: true,
      token: { max_amount: o.limitMinor, frequency: "as_presented", expire_at: Math.floor(Date.now() / 1000) + 10 * 365 * 86400 } }) })).id;
    return { customer, order };
  }
  async announce(o: { orderId: string; amountMinor: number; currency: string; token: string; after: Date }) {
    const r = await this.call("/orders", { method: "POST", body: JSON.stringify({ amount: o.amountMinor, currency: o.currency, receipt: o.orderId, payment_capture: true, notification: { token_id: o.token, payment_after: Math.floor(o.after.getTime() / 1000) } }) });
    return z.object({ id: z.string() }).parse(r).id;
  }
  async charge(o: { providerOrderId: string; amountMinor: number; currency: string; customer: string; token: string; email: string; phone: string }): Promise<{ refused: string } | PaymentEvent> {
    try {
      const r = z.object({ razorpay_payment_id: z.string() }).parse(await this.call("/payments/create/recurring", { method: "POST", body: JSON.stringify({ email: o.email, contact: o.phone, amount: o.amountMinor, currency: o.currency, order_id: o.providerOrderId, customer_id: o.customer, token: o.token, recurring: true }) }));
      // The webhook brings the result. Asking now only saves the wait.
      const p = await this.call(`/payments/${encodeURIComponent(r.razorpay_payment_id)}`).then((x) => payment.parse(x), () => null);
      return p?.status === "captured" ? toEvent("payment.captured", p) : { type: "ignored" };
    } catch (e) { if (e instanceof GatewayError && e.status === 400) return { refused: e.reason ?? "The gateway refused this charge." }; throw e; }
  }
  async check(providerOrderId: string): Promise<PaymentEvent | "nothing" | "waiting"> {
    const { items } = z.object({ items: z.array(payment) }).parse(await this.call(`/orders/${encodeURIComponent(providerOrderId)}/payments`));
    const paid = items.find((p) => p.status === "captured"); if (paid) return toEvent("payment.captured", paid);
    if (items.some((p) => p.status !== "failed")) return "waiting";
    return items[0] ? toEvent("payment.failed", items[0]) : "nothing";
  }
  async forget(o: { customer: string; token: string }) {
    try { await this.call(`/customers/${encodeURIComponent(o.customer)}/tokens/${encodeURIComponent(o.token)}`, { method: "DELETE" }); }
    catch (e) { if (!(e instanceof GatewayError) || ![400, 404].includes(e.status)) throw e; } // already gone
  }

  verifyWebhook(rawBody: string, headers: Headers) {
    if (!verifyHmac(this.cfg.webhookSecret, rawBody, headers.get("x-razorpay-signature"))) return null;
    let json: unknown;
    try { json = JSON.parse(rawBody); } catch { return null; }
    const parsed = webhook.safeParse(json);
    // The body hash is signed, the event-id header is not. Hashing means a replay cannot pose as a new event.
    const eventId = createHash("sha256").update(rawBody).digest("hex");
    if (!parsed.success) return { eventId, eventType: "unknown", payload: json, event: { type: "ignored" as const } };
    const ended = ENDED.includes(parsed.data.event) && parsed.data.payload.token?.entity.id;
    if (ended) return { eventId, eventType: parsed.data.event, payload: json, event: { type: "approval_ended" as const, token: ended } };
    return { eventId, eventType: parsed.data.event, payload: json, event: parsed.data.event.startsWith("refund.") && parsed.data.payload.refund ? { type: "refund" as const, ...report(parsed.data.payload.refund.entity) } : toEvent(parsed.data.event, parsed.data.payload.payment?.entity) };
  }

  /** The browser's word is not enough: check its signature, then ask Razorpay what really happened. */
  async confirmCheckout(o: { providerOrderId: string; paymentId: string; signature: string }): Promise<PaymentEvent | null> {
    if (!verifyHmac(this.cfg.keySecret, `${o.providerOrderId}|${o.paymentId}`, o.signature)) return null;
    const p = payment.parse(await this.call(`/payments/${encodeURIComponent(o.paymentId)}`));
    if (p.order_id !== o.providerOrderId) return null;
    return p.status === "captured" ? toEvent("payment.captured", p) : { type: "ignored" };
  }
}
