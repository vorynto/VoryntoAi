import { randomUUID } from "node:crypto";
import { hmac, verifyHmac } from "./signature";
import type { PaymentEvent, PaymentProvider, RefundAnswer } from "./types";

type Body = { id: string; event: PaymentEvent };

/** A stand-in gateway for development. It sends signed webhooks through the same handler as the real one. No money moves. */
export class SandboxProvider implements PaymentProvider {
  readonly name = "sandbox";
  constructor(private secret: string) {}
  async createOrder(o: { orderId: string }) { return `sbx_order_${o.orderId}`; }
  async refund(o: { id: string; paymentId: string; amountMinor: number; currency: string }): Promise<RefundAnswer> { return { paymentId: o.paymentId, refundId: `sbx_refund_${o.id}`, ours: o.id, amountMinor: o.amountMinor, currency: o.currency, status: "done" }; }
  verifyWebhook(rawBody: string, headers: Headers) {
    if (!verifyHmac(this.secret, rawBody, headers.get("x-sandbox-signature"))) return null;
    const b = JSON.parse(rawBody) as Body;
    return { eventId: b.id, eventType: `payment.${b.event.type}`, payload: b, event: b.event };
  }
  signedWebhook(event: PaymentEvent) {
    const body = JSON.stringify({ id: `evt_${randomUUID()}`, event } satisfies Body);
    return { body, headers: new Headers({ "x-sandbox-signature": hmac(this.secret, body) }) };
  }
}
