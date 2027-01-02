"use client";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { confirmApproval, confirmRazorpay } from "../../actions";
type Rzp = new (o: object) => { open(): void; on(e: string, cb: () => void): void };
export function RazorpayButton(p: { orderId: string; keyId: string; providerOrderId: string; amount: number; currency: string; email: string; /** Set when the customer is approving automatic renewals rather than paying an order. */ approval?: { customer: string; back: string } }) {
  const router = useRouter(); const [ready, setReady] = useState(false); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const open = () => {
    const R = (window as unknown as { Razorpay: Rzp }).Razorpay;
    const r = new R({ key: p.keyId, order_id: p.providerOrderId, amount: p.amount, currency: p.currency, prefill: { email: p.email }, ...(p.approval ? { customer_id: p.approval.customer, recurring: "1" } : {}),
      handler: async (x: { razorpay_payment_id: string; razorpay_signature: string }) => { setBusy(true); await (p.approval ? confirmApproval : confirmRazorpay)({ order: p.orderId, paymentId: x.razorpay_payment_id, signature: x.razorpay_signature }).catch(() => null); router.push(p.approval?.back ?? `/checkout/status/${p.orderId}`); } });
    r.on("payment.failed", () => setError("That payment didn’t go through. You can try another method."));
    r.open();
  };
  return <div className="mt-6 space-y-4"><Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setReady(true)} onError={() => setError("The payment window couldn’t load. Check your connection or ad blocker, then refresh.")} /><p className="text-muted">{p.approval ? "You’ll approve it with your bank or UPI app, through Razorpay." : "You’ll pay securely through Razorpay by UPI, card or net banking."}</p><Button className="w-full" disabled={!ready || busy} onClick={open}>{busy ? "Confirming…" : ready ? p.approval ? "Approve" : "Pay now" : "Loading…"}</Button>{error && <Notice tone="danger">{error}</Notice>}</div>;
}
