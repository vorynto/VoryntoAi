import "server-only";
import { errorMessage } from "@/lib/errors";
import { serviceClient } from "@/lib/supabase/server";
import { applyPaymentEvent, autopayGateway } from "./index";

type Job = { do: "announce" | "collect" | "check" | "return" | "clear"; charge?: string; order?: string; provider_order?: string; mandate?: string; payment?: string; amount: number; currency: string; after: string; customer: string; token: string; phone: string; email: string };
const must = async (call: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await call; if (error) throw new Error(error.message); };

/** Carries what the database decided to the gateway, and brings the answers back. Each step can be repeated without charging twice. */
export async function runAutopay() {
  const gateway = autopayGateway(); if (!gateway) return { off: true };
  const db = serviceClient(), { data, error } = await db.rpc("run_autopay", { p_provider: gateway.name }); if (error) throw new Error(error.message);
  const done: Record<string, number> = {};
  for (const j of data as unknown as Job[]) {
    try {
      if (j.do === "announce") { const id = await gateway.announce({ orderId: j.order!, amountMinor: j.amount, currency: j.currency, token: j.token, after: new Date(j.after) }); await must(db.rpc("autopay_announced", { p_charge: j.charge!, p_provider_order_id: id, p_after: j.after })); }
      else if (j.do === "collect") {
        const claim = await db.rpc("claim_autopay", { p_charge: j.charge! }); if (claim.error) throw new Error(claim.error.message); if (!claim.data) continue;
        const r = await gateway.charge({ providerOrderId: j.provider_order!, amountMinor: j.amount, currency: j.currency, customer: j.customer, token: j.token, email: j.email, phone: j.phone });
        if ("refused" in r) await must(db.rpc("autopay_refused", { p_charge: j.charge!, p_reason: r.refused })); else await applyPaymentEvent(gateway.name, r);
      } else if (j.do === "check") {
        const r = await gateway.check(j.provider_order!); if (r === "waiting") continue;
        if (r === "nothing") await must(db.rpc("autopay_refused", { p_charge: j.charge!, p_reason: "The charge never reached the gateway." })); else await applyPaymentEvent(gateway.name, r);
      } else if (j.do === "return") {
        const r = await gateway.refund({ id: j.mandate!, paymentId: j.payment!, amountMinor: j.amount, currency: j.currency }); if ("refused" in r) console.error("The approval rupee could not be returned", { mandate: j.mandate, reason: r.refused });
        await must(db.rpc("autopay_tidied", { p_mandate: j.mandate!, p_what: "return" }));
      } else { await gateway.forget({ customer: j.customer, token: j.token }); await must(db.rpc("autopay_tidied", { p_mandate: j.mandate!, p_what: "clear" })); }
      done[j.do] = (done[j.do] ?? 0) + 1;
    } catch (e) { console.error("Automatic renewal step not finished, will look again", { step: j.do, charge: j.charge, mandate: j.mandate, error: String(e) }); done.unfinished = (done.unfinished ?? 0) + 1; }
  }
  return done;
}

/** Opens the approval at the gateway. The customer then confirms it with their own bank or UPI app. */
export async function openApproval(o: { user: string; tenant: string; phone: string; name: string; email: string }): Promise<{ id: string } | { error: string }> {
  const gateway = autopayGateway(); if (!gateway) return { error: "Automatic renewal isn’t available yet." };
  const db = serviceClient(), { data: m, error } = await db.rpc("begin_autopay", { p_user: o.user, p_tenant: o.tenant, p_provider: gateway.name, p_phone: o.phone }).single<{ id: string; limit_minor: number; currency: string; phone: string; approval_order_id: string | null }>();
  if (error || !m) return { error: errorMessage(error) };
  if (!m.approval_order_id) {
    try { const a = await gateway.startApproval({ mandateId: m.id, name: o.name, email: o.email, phone: m.phone, limitMinor: m.limit_minor, currency: m.currency }); await must(db.rpc("attach_autopay_order", { p_mandate: m.id, p_customer: a.customer, p_order: a.order })); }
    catch (e) { console.error("Approval could not be opened", String(e)); return { error: "The payment gateway isn’t responding. Nothing has changed. Try again in a minute." }; }
  }
  return { id: m.id };
}
