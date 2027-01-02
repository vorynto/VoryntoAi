/** What the gateway told us, after the signature was checked. */
export type PaymentEvent =
  | { type: "captured"; providerOrderId: string; paymentId: string; amountMinor: number; currency: string; method?: string }
  | { type: "failed"; providerOrderId: string; paymentId: string; amountMinor: number; currency: string; reason: string }
  | RefundEvent
  | { type: "ignored" };
export type RefundReport = { paymentId: string; refundId: string; ours: string | null; amountMinor: number; currency: string; status: "processing" | "done" | "failed" };
export type RefundEvent = { type: "refund" } & RefundReport;
/** "refused" means the gateway said no. Anything else that goes wrong throws, because the refund may still have been made. */
export type RefundAnswer = RefundReport | { refused: string };

export type VerifiedWebhook = { eventId: string; eventType: string; payload: unknown; event: PaymentEvent };

export interface PaymentProvider {
  readonly name: "razorpay" | "sandbox";
  createOrder(o: { orderId: string; amountMinor: number; currency: string }): Promise<string>;
  /** Sends a refund, or finds the one already sent for the same id. Calling it again never refunds twice. */
  refund(o: { id: string; paymentId: string; amountMinor: number; currency: string }): Promise<RefundAnswer>;
  /** Returns null when the signature is wrong. Never throws on bad input. */
  verifyWebhook(rawBody: string, headers: Headers): VerifiedWebhook | null;
}
