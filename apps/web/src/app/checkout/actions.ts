"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { CATEGORIES, GSTIN, STATES } from "@/lib/content/places";
import { getLegalVersion } from "@/lib/site";
import { dispatchEmails } from "@/lib/email/dispatch";
import { env } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { openApproval, runAutopay } from "@/lib/payments/autopay";
import { applyPaymentEvent, handleWebhook, openOrder, razorpay, sandbox } from "@/lib/payments";
import { clientInfo, withinRate } from "@/lib/request";
import { requireUser } from "@/lib/session";
import { serviceClient, userClient } from "@/lib/supabase/server";

const purchase = z.object({
  kind: z.enum(["new", "activate", "renewal", "change", "addon"]), tenant: z.uuid().optional(), version: z.uuid().optional(),
  interval: z.enum(["monthly", "quarterly", "annual"]).optional(), addon: z.uuid().optional(), quantity: z.coerce.number().int().min(1).max(1000).default(1),
});
const billing = z.object({
  billing_name: z.string().trim().min(2, "Enter the name for the invoice.").max(160), address: z.string().trim().min(5, "Enter your billing address.").max(400),
  state: z.enum(STATES, "Choose your state."), pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code."),
  gstin: z.string().trim().toUpperCase().refine((v) => !v || GSTIN.test(v), "That GSTIN isn’t in the right format. Leave it blank if you don’t have one."),
});
const company = z.object({
  company_name: z.string().trim().min(2, "Enter your company name.").max(120), business_category: z.enum(CATEGORIES, "Choose a business category."),
  city: z.string().trim().max(80), website: z.string().trim().max(200).refine((v) => !v || /^https?:\/\/[^\s]+\.[^\s]+$/.test(v), "Enter the website with https://, or leave it blank."),
});
const clean = (d: FormData) => Object.fromEntries([...d].filter(([, v]) => v !== ""));
export type Quote = { lines: { label: string; amount_minor: number }[]; currency: string; subtotal_minor: number; discount_minor: number; tax_minor: number; total_minor: number; tax_breakdown: { rate_bps?: number; cgst_minor?: number; igst_minor?: number } };

export async function getQuote(input: { kind: string; tenant?: string; version?: string; interval?: string; addon?: string; quantity: number; coupon?: string; state?: string }): Promise<{ quote?: Quote; error?: string }> {
  const user = await requireUser();
  const p = purchase.safeParse(input);
  if (!p.success) return { error: "This checkout link is incomplete. Start again from Pricing." };
  if (input.coupon && !(await withinRate("coupon", 30, 600, user.id))) return { error: "Too many coupon attempts. Try again later." };
  const { data, error } = await serviceClient().rpc("quote_order", { p_user: user.id, p_tenant: (p.data.tenant ?? null) as string, p_kind: p.data.kind, p_version: p.data.version, p_interval: p.data.interval, p_addon: p.data.addon, p_quantity: p.data.quantity, p_coupon: input.coupon || undefined, p_state: input.state || undefined });
  return error ? { error: errorMessage(error) } : { quote: data as unknown as Quote };
}

export async function placeOrder(_: ActionState, data: FormData): Promise<ActionState> {
  const user = await requireUser();
  const p = purchase.safeParse(clean(data));
  if (!p.success) return { error: "This checkout link is incomplete. Start again from Pricing." };
  const b = billing.safeParse({ gstin: "", ...Object.fromEntries(data) });
  if (!b.success) return { error: b.error.issues[0]!.message };
  if (data.get("terms") !== "on") return { error: "Accept the terms to continue." };
  let co: Record<string, string> | undefined;
  if (p.data.kind === "new") {
    const c = company.safeParse(Object.fromEntries(data));
    if (!c.success) return { error: c.error.issues[0]!.message };
    co = { name: c.data.company_name, business_category: c.data.business_category, city: c.data.city, website: c.data.website, state: b.data.state, gstin: b.data.gstin, country: "IN" };
  }
  if (!(await withinRate("order", 20, 3600, user.id))) return { error: "Too many attempts. Try again later." };
  const { ip, userAgent } = await clientInfo();
  await serviceClient().rpc("record_consent", { p_document: "refund_policy", p_version: await getLegalVersion("refunds"), p_ip: ip ?? undefined, p_user_agent: userAgent, p_user: user.id });
  const r = await openOrder({
    p_user: user.id, p_tenant: p.data.tenant ?? null, p_kind: p.data.kind, p_version: p.data.version, p_interval: p.data.interval, p_addon: p.data.addon, p_quantity: p.data.quantity,
    p_coupon: String(data.get("coupon") ?? "").trim() || undefined, p_company: co,
    p_billing: { name: b.data.billing_name, address: b.data.address, state: b.data.state, pincode: b.data.pincode, gstin: b.data.gstin, country: "IN", email: user.email ?? "" },
  });
  if (r.error || !r.order) return { error: r.error };
  redirect(r.order.total_minor === 0 ? `/checkout/status/${r.order.id}` : `/checkout/pay/${r.order.id}`);
}

export async function startTrial(_: ActionState, data: FormData): Promise<ActionState> {
  const user = await requireUser();
  const p = purchase.safeParse(clean(data));
  const c = company.extend({ state: z.enum(STATES, "Choose your state.") }).safeParse(Object.fromEntries(data));
  if (!p.success || !p.data.version || !p.data.interval) return { error: "This link is incomplete. Start again from Pricing." };
  if (!c.success) return { error: c.error.issues[0]!.message };
  if (!(await withinRate("trial", 5, 86400))) return { error: "Too many trials from this connection today. Contact us and we’ll help." };
  const db = serviceClient();
  const { data: id, error } = await db.rpc("start_trial", { p_user: user.id, p_version: p.data.version, p_interval: p.data.interval, p_company: { name: c.data.company_name, business_category: c.data.business_category, city: c.data.city, website: c.data.website, state: c.data.state, country: "IN" } });
  if (error) return { error: errorMessage(error) };
  after(() => dispatchEmails());
  const { data: t } = await db.from("tenants").select("slug").eq("id", id).single();
  redirect(`/app/${t!.slug}/onboarding`);
}

async function ownOrder(orderId: string) {
  const user = await requireUser();
  if (!z.uuid().safeParse(orderId).success) return null;
  return (await serviceClient().from("orders").select("*").eq("id", orderId).eq("user_id", user.id).maybeSingle()).data;
}
export async function simulatePayment(data: FormData) {
  if (env().PAYMENT_PROVIDER !== "sandbox") throw new Error("Sandbox payments are disabled");
  const o = await ownOrder(String(data.get("order")));
  if (!o?.provider_order_id || o.provider !== "sandbox") throw new Error("Order not found");
  const base = { providerOrderId: o.provider_order_id, paymentId: `sbx_pay_${crypto.randomUUID()}`, amountMinor: o.total_minor, currency: o.currency };
  const provider = sandbox();
  const { body, headers } = provider.signedWebhook(data.get("outcome") === "success" ? { type: "captured", ...base, method: "sandbox" } : { type: "failed", ...base, reason: "Declined by the test bank" });
  await handleWebhook(provider, body, headers);
  after(() => dispatchEmails());
  redirect(data.get("outcome") === "success" ? `/checkout/status/${o.id}` : `/checkout/pay/${o.id}?failed=1`);
}
export async function confirmRazorpay(input: { order: string; paymentId: string; signature: string }): Promise<{ ok: boolean }> {
  const o = await ownOrder(input.order);
  if (!o?.provider_order_id || o.provider !== "razorpay") return { ok: false };
  try {
    const event = await razorpay().confirmCheckout({ providerOrderId: o.provider_order_id, paymentId: input.paymentId, signature: input.signature });
    if (event) { await applyPaymentEvent("razorpay", event); after(() => dispatchEmails()); }
    return { ok: !!event };
  } catch (e) { console.error("Razorpay confirmation failed; the webhook will complete it", e); return { ok: true }; }
}

/** Starts the one-time approval for automatic renewals. Nothing is charged for the plan here. */
export async function startAutopay(_: ActionState, data: FormData): Promise<ActionState> {
  const user = await requireUser(), slug = String(data.get("slug") ?? "");
  if (!(await withinRate("autopay", 10, 3600, user.id))) return { error: "Too many attempts. Try again later." };
  const db = await userClient(), [{ data: t }, { data: me }] = await Promise.all([db.from("tenants").select("id").eq("slug", slug).maybeSingle(), db.from("profiles").select("full_name").eq("id", user.id).single()]);
  if (!t) return { error: errorMessage({ message: "NOT_FOUND" }) };
  const r = await openApproval({ user: user.id, tenant: t.id, phone: String(data.get("phone") ?? ""), name: me?.full_name || "Customer", email: user.email ?? "" });
  if ("error" in r) return { error: r.error };
  redirect(`/checkout/approve/${r.id}`);
}
async function ownApproval(id: string) {
  const user = await requireUser(); if (!z.uuid().safeParse(id).success) return null;
  return (await serviceClient().from("autopay_mandates").select("*, tenants(slug)").eq("id", id).eq("user_id", user.id).maybeSingle()).data;
}
export async function simulateApproval(data: FormData) {
  if (env().PAYMENT_PROVIDER !== "sandbox") throw new Error("Sandbox payments are disabled");
  const m = await ownApproval(String(data.get("mandate"))), how = String(data.get("outcome"));
  if (!m?.approval_order_id || m.provider !== "sandbox") throw new Error("Approval not found");
  const back = `/app/${m.tenants!.slug}/billing`; if (how === "no") redirect(`${back}?autopay=no`);
  const provider = sandbox(), { body, headers } = provider.signedWebhook({ type: "captured", providerOrderId: m.approval_order_id, paymentId: `sbx_pay_${crypto.randomUUID()}`, amountMinor: 100, currency: m.currency, method: "sandbox", token: `sbx_token_${how === "later_fails" ? "declines" : "pays"}_${m.id}`, label: "Test card" });
  await handleWebhook(provider, body, headers);
  after(async () => { await runAutopay(); await dispatchEmails(); });
  redirect(`${back}?autopay=on`);
}
export async function confirmApproval(input: { order: string; paymentId: string; signature: string }): Promise<{ ok: boolean }> {
  const m = await ownApproval(input.order); if (!m?.approval_order_id || m.provider !== "razorpay") return { ok: false };
  try {
    const event = await razorpay().confirmCheckout({ providerOrderId: m.approval_order_id, paymentId: input.paymentId, signature: input.signature });
    if (event) { await applyPaymentEvent("razorpay", event); after(async () => { await runAutopay(); await dispatchEmails(); }); }
    return { ok: !!event };
  } catch (e) { console.error("Approval not confirmed; the webhook will complete it", String(e)); return { ok: true }; }
}
