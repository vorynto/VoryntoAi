import "server-only";
import { env } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { serviceClient } from "@/lib/supabase/server";
import { RazorpayProvider } from "./razorpay";
import { SandboxProvider } from "./sandbox";
import type { Autopay, PaymentEvent, PaymentProvider, RefundReport } from "./types";

export function razorpay() {
  const e = env();
  return new RazorpayProvider({ keyId: e.RAZORPAY_KEY_ID!, keySecret: e.RAZORPAY_KEY_SECRET!, webhookSecret: e.RAZORPAY_WEBHOOK_SECRET! });
}
export const sandbox = () => new SandboxProvider(env().SANDBOX_WEBHOOK_SECRET!);
/** Only the configured provider exists. With Razorpay active, the sandbox webhook is a 404. */
export const activeProvider = (): PaymentProvider => (env().PAYMENT_PROVIDER === "razorpay" ? razorpay() : sandbox());

/** Null while automatic renewals can't be offered. With Razorpay they also need email, because people must hear before each charge. */
export const autopayGateway = (): (PaymentProvider & Autopay) | null => { const e = env(); return e.PAYMENT_PROVIDER === "sandbox" ? sandbox() : e.RAZORPAY_AUTOPAY === "on" && e.SMTP_URL ? razorpay() : null; };

/** Records what the gateway reported, then provisions. Both steps are idempotent, so callers may repeat this freely. */
export async function applyPaymentEvent(provider: string, event: PaymentEvent): Promise<"processed" | "ignored"> {
  if (event.type === "ignored") return "ignored";
  const db = serviceClient();
  if (event.type === "refund") return (await saveRefund(provider, event)) === "unknown_payment" ? "ignored" : "processed";
  if (event.type === "approval_ended") { const { data, error } = await db.rpc("end_autopay_token", { p_provider: provider, p_token: event.token }); if (error) throw new Error(`Ending the approval failed: ${error.message}`); return data === "recorded" ? "processed" : "ignored"; }
  const base = { p_provider: provider, p_provider_order_id: event.providerOrderId, p_provider_payment_id: event.paymentId, p_amount: event.amountMinor, p_currency: event.currency };
  const { data, error } = event.type === "captured"
    ? await db.rpc("record_payment", { ...base, p_method: event.method })
    : await db.rpc("record_payment_failure", { ...base, p_reason: event.reason });
  if (error) throw new Error(`Recording payment failed: ${error.message}`);
  const r = data as { outcome: string; order_id?: string };
  if (r.outcome === "unknown_order") {
    if (event.type !== "captured") return "ignored";
    const a = await db.rpc("record_autopay_approval", { p_provider: provider, p_provider_order_id: event.providerOrderId, p_payment: event.paymentId, p_amount: event.amountMinor, p_token: (event.token ?? null) as string, p_label: (event.label ?? null) as string });
    if (a.error) throw new Error(`Recording the approval failed: ${a.error.message}`); return a.data === "unknown_order" ? "ignored" : "processed";
  }
  if (event.type === "captured" && r.order_id && ["recorded", "already_recorded"].includes(r.outcome)) await provisionOrder(r.order_id);
  return "processed";
}

async function saveRefund(provider: string, r: RefundReport) {
  const { data, error } = await serviceClient().rpc("record_refund", { p_provider: provider, p_provider_payment_id: r.paymentId, p_provider_refund_id: r.refundId, p_refund: r.ours as string, p_amount: r.amountMinor, p_currency: r.currency, p_status: r.status });
  if (error) throw new Error(`Recording refund failed: ${error.message}`); return data;
}
/** Sends a refund staff asked for, or asks the gateway how it is going. Safe to repeat: the gateway knows our refund id. */
export async function sendRefund(refundId: string): Promise<{ error: string } | { status: "processing" | "done" | "failed" }> {
  const db = serviceClient(); const { data: r } = await db.from("refunds").select("id, amount_minor, currency, provider, status, payments(provider_payment_id)").eq("id", refundId).maybeSingle(); if (!r?.payments) return { error: errorMessage({ message: "NOT_FOUND" }) };
  if (r.status === "done" || r.status === "failed") return { status: r.status }; const gateway = activeProvider(), payment = r.payments.provider_payment_id;
  if (gateway.name !== r.provider) return { error: "This was paid through a different gateway. Refund it there." };
  try {
    const a = await gateway.refund({ id: r.id, paymentId: payment, amountMinor: r.amount_minor, currency: r.currency });
    if ("refused" in a) { const { error } = await db.rpc("record_refund", { p_provider: r.provider, p_provider_payment_id: payment, p_provider_refund_id: null as unknown as string, p_refund: r.id, p_amount: r.amount_minor, p_currency: r.currency, p_status: "failed", p_failure: a.refused }); if (error) throw new Error(error.message); return { error: `The gateway refused it: ${a.refused}` }; }
    await saveRefund(r.provider, a); return { status: a.status };
  } catch (e) { console.error("Refund not confirmed", { refundId, error: String(e) }); return { error: "The gateway didn’t confirm this refund. Press “Check again” on it below. It can’t be refunded twice." }; }
}

/** A failure is stored on the job and retried by the lifecycle cron, so it is logged rather than thrown. */
export async function provisionOrder(orderId: string) {
  const { data, error } = await serviceClient().rpc("run_provisioning", { p_order: orderId });
  if (error) throw new Error(`Provisioning call failed: ${error.message}`);
  const r = data as { status: string; tenant_id?: string; error?: string };
  if (r.status === "failed") console.error("Provisioning failed, will retry", { orderId, error: r.error });
  return r;
}

export async function handleWebhook(provider: PaymentProvider, rawBody: string, headers: Headers): Promise<number> {
  const verified = provider.verifyWebhook(rawBody, headers);
  if (!verified) return 401;
  const db = serviceClient();
  const key = { provider: provider.name, event_id: verified.eventId };
  const ins = await db.from("billing_webhook_events").upsert({ ...key, event_type: verified.eventType, payload: verified.payload as never }, { onConflict: "provider,event_id", ignoreDuplicates: true });
  if (ins.error) return 500;
  const { data: row } = await db.from("billing_webhook_events").select("id, status, attempts").match(key).single();
  if (!row) return 500;
  if (row.status === "processed" || row.status === "ignored") return 200;
  try {
    const status = await applyPaymentEvent(provider.name, verified.event);
    await db.from("billing_webhook_events").update({ status, attempts: row.attempts + 1, error: null, processed_at: new Date().toISOString() }).eq("id", row.id);
    return 200;
  } catch (e) {
    await db.from("billing_webhook_events").update({ status: "failed", attempts: row.attempts + 1, error: String(e).slice(0, 500) }).eq("id", row.id);
    return 500; // the gateway will deliver it again
  }
}

/** Creates (or reuses) our order and its counterpart at the gateway. Free orders skip the gateway. */
export async function openOrder(args: Omit<Parameters<typeof rpcCreate>[0], "p_provider">) {
  const provider = activeProvider();
  const { data: order, error } = await rpcCreate({ ...args, p_provider: provider.name });
  if (error || !order) return { error: errorMessage(error) };
  const db = serviceClient();
  if (order.total_minor === 0) {
    const { error: e } = await db.rpc("complete_free_order", { p_order: order.id });
    if (e) return { error: errorMessage(e) };
    await provisionOrder(order.id);
  } else if (!order.provider_order_id) {
    try {
      const id = await provider.createOrder({ orderId: order.id, amountMinor: order.total_minor, currency: order.currency });
      const { error: e } = await db.rpc("attach_provider_order", { p_order: order.id, p_provider_order_id: id });
      if (e) throw new Error(e.message);
    } catch (e) {
      console.error("Payment gateway order failed", e);
      return { error: "The payment gateway isn’t responding. You haven’t been charged. Try again in a minute." };
    }
  }
  return { order };
}
type CreateArgs = {
  /** Null for a first purchase. It has no SQL default, so leaving it out would not match the function. */
  p_tenant: string | null;
  p_user: string; p_kind: string; p_provider: string; p_version?: string; p_interval?: string; p_addon?: string;
  p_quantity?: number; p_coupon?: string; p_company?: Record<string, string>; p_billing?: Record<string, string>;
};
const rpcCreate = (a: CreateArgs) => serviceClient().rpc("create_order", a as CreateArgs & { p_tenant: string }).single<{ id: string; total_minor: number; currency: string; provider_order_id: string | null }>();
