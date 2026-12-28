import { randomUUID } from "node:crypto";
import { hmac, verifyHmac } from "./signature";
import type { PaymentEvent, PaymentProvider } from "./types";

type Body = { id: string; event: PaymentEvent };

/** A stand-in gateway for development. It sends signed webhooks through the same handler as the real one. No money moves. */
export class SandboxProvider implements PaymentProvider {
  readonly name = "sandbox";
  constructor(private secret: string) {}
  async createOrder(o: { orderId: string }) { return `sbx_order_${o.orderId}`; }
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
