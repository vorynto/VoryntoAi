import { createHash } from "node:crypto";
import { z } from "zod";
import { verifyHmac } from "./signature";
import type { PaymentEvent, PaymentProvider } from "./types";

const payment = z.object({
  id: z.string(), order_id: z.string(), amount: z.number().int(), currency: z.string(), status: z.string(),
  method: z.string().nullish(), error_description: z.string().nullish(),
});
const webhook = z.object({ event: z.string(), payload: z.object({ payment: z.object({ entity: payment }).optional() }) });
export type RazorpayPayment = z.infer<typeof payment>;

const toEvent = (event: string, p: RazorpayPayment | undefined): PaymentEvent => {
  if (!p) return { type: "ignored" };
  const base = { providerOrderId: p.order_id, paymentId: p.id, amountMinor: p.amount, currency: p.currency };
  if (event === "payment.captured") return { type: "captured", ...base, method: p.method ?? undefined };
  if (event === "payment.failed") return { type: "failed", ...base, reason: p.error_description ?? "Payment failed" };
  return { type: "ignored" };
};

export class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay";
  constructor(private cfg: { keyId: string; keySecret: string; webhookSecret: string }, private http: typeof fetch = fetch) {}

  private async call(path: string, init: RequestInit = {}) {
    const res = await this.http(`https://api.razorpay.com/v1${path}`, {
      ...init,
      headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`${this.cfg.keyId}:${this.cfg.keySecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Razorpay ${path.split("/")[1]} returned ${res.status}`);
    return res.json() as Promise<unknown>;
  }

  async createOrder(o: { orderId: string; amountMinor: number; currency: string }) {
    const r = await this.call("/orders", { method: "POST", body: JSON.stringify({ amount: o.amountMinor, currency: o.currency, receipt: o.orderId }) });
    return z.object({ id: z.string() }).parse(r).id;
  }

  verifyWebhook(rawBody: string, headers: Headers) {
    if (!verifyHmac(this.cfg.webhookSecret, rawBody, headers.get("x-razorpay-signature"))) return null;
    let json: unknown;
    try { json = JSON.parse(rawBody); } catch { return null; }
    const parsed = webhook.safeParse(json);
    // The body hash is signed, the event-id header is not. Hashing means a replay cannot pose as a new event.
    const eventId = createHash("sha256").update(rawBody).digest("hex");
    if (!parsed.success) return { eventId, eventType: "unknown", payload: json, event: { type: "ignored" as const } };
    return { eventId, eventType: parsed.data.event, payload: json, event: toEvent(parsed.data.event, parsed.data.payload.payment?.entity) };
  }

  /** The browser's word is not enough: check its signature, then ask Razorpay what really happened. */
  async confirmCheckout(o: { providerOrderId: string; paymentId: string; signature: string }): Promise<PaymentEvent | null> {
    if (!verifyHmac(this.cfg.keySecret, `${o.providerOrderId}|${o.paymentId}`, o.signature)) return null;
    const p = payment.parse(await this.call(`/payments/${encodeURIComponent(o.paymentId)}`));
    if (p.order_id !== o.providerOrderId) return null;
    return p.status === "captured" ? toEvent("payment.captured", p) : { type: "ignored" };
  }
}
