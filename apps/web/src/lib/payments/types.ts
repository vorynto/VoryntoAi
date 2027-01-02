/** What the gateway told us, after the signature was checked. */
export type PaymentEvent =
  | { type: "captured"; providerOrderId: string; paymentId: string; amountMinor: number; currency: string; method?: string; /** Set when the customer also approved automatic renewals. */ token?: string; label?: string }
  | { type: "failed"; providerOrderId: string; paymentId: string; amountMinor: number; currency: string; reason: string }
  | RefundEvent
  /** The customer or their bank cancelled an approval. */
  | { type: "approval_ended"; token: string }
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

/** Automatic renewals: the customer approves once, and each later charge is announced before it is taken. */
export interface Autopay {
  startApproval(o: { mandateId: string; name: string; email: string; phone: string; limitMinor: number; currency: string }): Promise<{ customer: string; order: string }>;
  /** Makes the gateway's order and lets the bank tell the customer. Returns the order id. */
  announce(o: { orderId: string; amountMinor: number; currency: string; token: string; after: Date }): Promise<string>;
  /** "ignored" means the answer comes later. Throws when it can't tell whether the charge was taken. */
  charge(o: { providerOrderId: string; amountMinor: number; currency: string; customer: string; token: string; email: string; phone: string }): Promise<{ refused: string } | PaymentEvent>;
  /** What became of a charge nobody heard back about. "waiting" means it is still on its way. */
  check(providerOrderId: string): Promise<PaymentEvent | "nothing" | "waiting">;
  forget(o: { customer: string; token: string }): Promise<void>;
}
