import "server-only";
import { env } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { serviceClient } from "@/lib/supabase/server";
import { RazorpayProvider } from "./razorpay";
import { SandboxProvider } from "./sandbox";
import type { PaymentEvent, PaymentProvider } from "./types";

export function razorpay() {
  const e = env();
  return new RazorpayProvider({ keyId: e.RAZORPAY_KEY_ID!, keySecret: e.RAZORPAY_KEY_SECRET!, webhookSecret: e.RAZORPAY_WEBHOOK_SECRET! });
}
export const sandbox = () => new SandboxProvider(env().SANDBOX_WEBHOOK_SECRET!);
/** Only the configured provider exists. With Razorpay active, the sandbox webhook is a 404. */
export const activeProvider = (): PaymentProvider => (env().PAYMENT_PROVIDER === "razorpay" ? razorpay() : sandbox());

/** Records what the gateway reported, then provisions. Both steps are idempotent, so callers may repeat this freely. */
export async function applyPaymentEvent(provider: string, event: PaymentEvent): Promise<"processed" | "ignored"> {
  if (event.type === "ignored") return "ignored";
  const db = serviceClient();
  const base = { p_provider: provider, p_provider_order_id: event.providerOrderId, p_provider_payment_id: event.paymentId, p_amount: event.amountMinor, p_currency: event.currency };
  const { data, error } = event.type === "captured"
    ? await db.rpc("record_payment", { ...base, p_method: event.method })
    : await db.rpc("record_payment_failure", { ...base, p_reason: event.reason });
  if (error) throw new Error(`Recording payment failed: ${error.message}`);
  const r = data as { outcome: string; order_id?: string };
  if (r.outcome === "unknown_order") return "ignored";
  if (event.type === "captured" && r.order_id && ["recorded", "already_recorded"].includes(r.outcome)) await provisionOrder(r.order_id);
  return "processed";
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
