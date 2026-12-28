/** What the gateway told us, after the signature was checked. */
export type PaymentEvent =
  | { type: "captured"; providerOrderId: string; paymentId: string; amountMinor: number; currency: string; method?: string }
  | { type: "failed"; providerOrderId: string; paymentId: string; amountMinor: number; currency: string; reason: string }
  | { type: "ignored" };

export type VerifiedWebhook = { eventId: string; eventType: string; payload: unknown; event: PaymentEvent };

export interface PaymentProvider {
  readonly name: "razorpay" | "sandbox";
  createOrder(o: { orderId: string; amountMinor: number; currency: string }): Promise<string>;
  /** Returns null when the signature is wrong. Never throws on bad input. */
  verifyWebhook(rawBody: string, headers: Headers): VerifiedWebhook | null;
}
