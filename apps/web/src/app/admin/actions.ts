"use server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { CATALOG_TAG } from "@/lib/catalog";
import { STATES } from "@/lib/content/places";
import { sendNotices } from "@/lib/send-notices";
import { errorMessage } from "@/lib/errors";
import { isInterval, INTERVALS, toCode } from "@/lib/format";
import { sendRefund } from "@/lib/payments";
import { getStaff } from "@/lib/session";

/* Every function runs as the staff member. The database checks their platform permission and writes the audit entry. */
const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const plain = (v: string) => v.replace(/[₹,\s]/g, ""); // "₹4,999" as people type it
const rupees = (raw: string) => { const v = plain(raw); if (!/^\d{1,9}(\.\d{1,2})?$/.test(v)) return null; const [a, b = ""] = v.split("."); return Number(a) * 100 + Number(b.padEnd(2, "0")); };
const endOfDay = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T23:59:59+05:30` : null);
const done = (path: string, ok: string): ActionState => { revalidatePath(path, "layout"); return { ok }; };

function subscriptionInput(data: FormData): { error: string } | { value: { version: string; interval: string; mode: string; amount: number | null; end: string } } {
  const amountText = str(data, "amount"); const amount = amountText ? rupees(amountText) : null; const end = endOfDay(str(data, "ends_at"));
  if (!str(data, "version")) return { error: "Choose a plan." };
  if (!isInterval(data.get("interval"))) return { error: "Choose a billing period." };
  if (amountText && amount === null) return { error: "Enter the amount in rupees, for example 25000 or 25000.50." };
  if (!end) return { error: "Choose an end date." };
  return { value: { version: str(data, "version"), interval: str(data, "interval"), mode: str(data, "mode"), amount, end } };
}
export async function createCompany(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const s = subscriptionInput(data); if ("error" in s) return s;
  const email = z.email().safeParse(str(data, "owner_email")); if (!email.success) return { error: "Enter the owner’s email address." };
  if (str(data, "name").length < 2) return { error: "Enter the company name." };
  const { data: id, error } = await db.rpc("admin_create_company", { p_company: { name: str(data, "name"), business_category: str(data, "business_category"), state: str(data, "state"), city: str(data, "city"), gstin: str(data, "gstin"), country: "IN" }, p_owner_email: email.data, p_plan_version: s.value.version, p_interval: s.value.interval, p_mode: s.value.mode, p_amount: s.value.amount as number, p_ends_at: s.value.end, p_note: str(data, "note") });
  if (error) return { error: errorMessage(error) };
  after(() => sendNotices()); revalidatePath("/admin", "layout"); redirect(`/admin/companies/${id}`);
}
export async function connectWhatsApp(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_connect_whatsapp", { p_tenant: str(data, "tenant"), p_brand: str(data, "brand"), p_name: str(data, "name"), p_phone: str(data, "phone"), p_phone_number_id: str(data, "phone_number_id"), p_waba_id: str(data, "waba_id") });
  return error ? { error: errorMessage(error) } : done("/admin", "Connected. The company can now choose who answers.");
}
export async function connectPage(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_connect_page", { p_tenant: str(data, "tenant"), p_brand: str(data, "brand"), p_name: str(data, "name"), p_page_id: str(data, "page_id"), p_instagram_id: str(data, "instagram_id") });
  return error ? { error: errorMessage(error) } : done("/admin", "Connected. The company can now switch automatic posting on.");
}
export async function assignSubscription(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const s = subscriptionInput(data); if ("error" in s) return s;
  const { error } = await db.rpc("admin_assign_subscription", { p_tenant: str(data, "tenant"), p_plan_version: s.value.version, p_interval: s.value.interval, p_mode: s.value.mode, p_amount: s.value.amount as number, p_ends_at: s.value.end, p_note: str(data, "note") });
  return error ? { error: errorMessage(error) } : done("/admin", "Subscription updated. It applies immediately.");
}
export async function setCompanyStatus(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const status = z.enum(["active", "suspended", "deactivated"]).parse(data.get("status"));
  const { error } = await db.rpc("admin_set_company_status", { p_tenant: str(data, "tenant"), p_status: status, p_reason: str(data, "reason") });
  return error ? { error: errorMessage(error) } : done("/admin", "Status updated.");
}
export async function setOverride(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const mode = str(data, "mode"); const limit = str(data, "limit");
  if (mode === "limit" && !/^\d{1,12}$/.test(limit)) return { error: "Enter the limit as a whole number." };
  const { error } = await db.rpc("admin_set_override", { p_tenant: str(data, "tenant"), p_feature: str(data, "feature"), p_enabled: mode !== "off", p_unlimited: mode === "unlimited", p_limit: (mode === "limit" ? Number(limit) : null) as number, p_expires_at: endOfDay(str(data, "expires_at")) as string, p_reason: str(data, "reason") });
  return error ? { error: errorMessage(error) } : done("/admin", "Override saved. It replaces the plan’s value.");
}
export async function clearOverride(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_clear_override", { p_tenant: str(data, "tenant"), p_feature: str(data, "feature") });
  return error ? { error: errorMessage(error) } : done("/admin", "Override removed.");
}
export async function supportAccess(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const tenant = str(data, "tenant");
  if (data.get("end")) { const { error } = await db.rpc("admin_end_support_access", { p_tenant: tenant }); return error ? { error: errorMessage(error) } : done("/admin", "Access ended."); }
  if (str(data, "reason").length < 10) return { error: "Describe why you need access, in at least 10 characters. The customer can see this." };
  const { error } = await db.rpc("admin_grant_support_access", { p_tenant: tenant, p_reason: str(data, "reason") });
  return error ? { error: errorMessage(error) } : done("/admin", "You have read-only access for 60 minutes.");
}

export async function savePlan(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const id = str(data, "id"); const prices = [];
  if (str(data, "name").length < 2) return { error: "Enter a plan name." };
  const code = id ? str(data, "code") : toCode(str(data, "code") || str(data, "name"));
  if (code.length < 2) return { error: "Enter a code with at least 2 English letters or numbers, such as growth." };
  for (const i of Object.keys(INTERVALS)) { const v = str(data, `price_${i}`); if (!v) continue; const a = rupees(v); if (a === null) return { error: `Enter the ${i} price in rupees.` }; prices.push({ billing_interval: i, currency: "INR", amount_minor: a }); }
  const sales = data.get("is_contact_sales") === "on";
  if (!prices.length && !sales) return { error: "Add at least one price, or mark the plan as “contact sales”." };
  const entitlements = [];
  for (const key of data.getAll("features").map(String)) { const mode = str(data, `mode_${key}`); if (mode === "off" || mode === "") continue; const limit = plain(str(data, `limit_${key}`));
    if (mode === "limit" && !/^\d{1,12}$/.test(limit)) return { error: `Enter a whole number for ${str(data, `label_${key}`)}.` };
    entitlements.push({ feature_key: key, is_unlimited: mode === "unlimited", limit_value: mode === "limit" ? Number(limit) : null }); }
  const { data: saved, error } = await db.rpc("admin_save_plan", { p_plan: (id || null) as string, p_meta: { code, name: str(data, "name"), description: str(data, "description"), status: str(data, "status") || "active", visibility: str(data, "visibility") || "public", is_recommended: data.get("is_recommended") === "on", is_contact_sales: sales, trial_days: Number(str(data, "trial_days")) || 0, display_order: Number(str(data, "display_order")) || 0 }, p_prices: prices, p_entitlements: entitlements });
  if (error) return { error: error.code === "23505" ? `Another plan already uses the code “${code}”. Enter a different one.` : errorMessage(error) };
  updateTag(CATALOG_TAG); revalidatePath("/admin", "layout");
  if (!id) redirect(`/admin/plans/${saved}`);
  return { ok: "Saved. The website shows it now. Existing customers keep the version they bought." };
}
export async function saveAddon(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const amount = rupees(str(data, "amount"));
  if (!amount) return { error: "Enter a price in rupees." };
  const r = z.object({ code: z.string().min(2, "Enter a code with at least 2 English letters or numbers, such as extra_seat."), name: z.string().min(2, "Enter a name."), feature_key: z.string().min(1, "Choose what it adds."), units: z.coerce.number().int().min(1), billing: z.enum(["recurring", "one_time"]) }).safeParse(Object.fromEntries(["code", "name", "feature_key", "units", "billing"].map((k) => [k, k === "code" ? toCode(str(data, "code") || str(data, "name"), "_") : str(data, k)])));
  if (!r.success) return { error: r.error.issues[0]!.message };
  const { error } = await db.from("addons").insert({ ...r.data, description: str(data, "description"), amount_minor: amount });
  if (error) return { error: errorMessage(error) }; updateTag(CATALOG_TAG); return done("/admin/plans", "Add-on published.");
}
export async function toggleAddon(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.from("addons").update({ status: data.get("status") === "archived" ? "archived" : "active" }).eq("id", str(data, "id"));
  if (error) return { error: errorMessage(error) }; updateTag(CATALOG_TAG); return done("/admin/plans", "Updated.");
}
export async function saveCoupon(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const code = str(data, "code").toUpperCase(); const pct = Number(str(data, "percent_off")); const max = str(data, "max_redemptions");
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { error: "Use 3 to 30 letters, numbers or dashes for the code." };
  if (!Number.isInteger(pct) || pct < 1 || pct > 100) return { error: "Enter a discount from 1 to 100 percent." };
  if (max && !/^[1-9]\d{0,6}$/.test(max)) return { error: "Enter a whole number for maximum uses." };
  const { error } = await db.from("coupons").insert({ code, percent_off: pct, max_redemptions: max ? Number(max) : null, valid_until: endOfDay(str(data, "valid_until")) });
  return error ? { error: errorMessage(error) } : done("/admin/plans", `${code} is active.`);
}
export async function toggleCoupon(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.from("coupons").update({ is_active: data.get("active") === "1" }).eq("id", str(data, "id"));
  return error ? { error: errorMessage(error) } : done("/admin/plans", "Updated.");
}
export async function setRelease(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_set_release_status", { p_feature: str(data, "feature"), p_status: z.enum(["available", "beta", "in_development"]).parse(data.get("status")) });
  if (error) return { error: errorMessage(error) }; updateTag(CATALOG_TAG); return done("/admin/settings", "Updated on the website and in every workspace.");
}
export async function retryProvisioning(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { data: r, error } = await db.rpc("admin_retry_provisioning", { p_order: str(data, "order") });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); revalidatePath("/admin", "layout");
  const x = r as { status: string; error?: string }; return x.status === "succeeded" ? { ok: "Provisioned." } : { error: `Still failing: ${x.error}` };
}
export async function setLeadStatus(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.from("website_leads").update({ status: z.enum(["new", "contacted", "closed"]).parse(data.get("status")) }).eq("id", str(data, "id"));
  return error ? { error: errorMessage(error) } : done("/admin/leads", "Updated.");
}
const hours = z.coerce.number().int("Use whole hours.").min(1, "Use at least 1 hour.").max(240, "Use at most 240 hours.");
const settings = {
  branding: z.object({ product_name: z.string().min(2, "Enter the product name.").max(40), primary: z.string().regex(/^#[0-9a-fA-F]{6}$/), secondary: z.string().regex(/^#[0-9a-fA-F]{6}$/), support_email: z.union([z.literal(""), z.email("Check the support email.")]), sales_email: z.union([z.literal(""), z.email("Check the sales email.")]), phone: z.string().max(30), announcement: z.string().max(200) }),
  company: z.object({ legal_name: z.string().min(2, "Enter the legal name."), gstin: z.string().toUpperCase().regex(/^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, "Check the GSTIN."), state: z.enum(STATES), address: z.string().max(400) }),
  billing: z.object({ tax_rate_bps: z.coerce.number().int().min(0).max(5000), grace_days: z.coerce.number().int().min(0).max(60), invoice_prefix: z.string().regex(/^[A-Z0-9]{2,6}$/, "Use 2 to 6 capital letters or numbers for the invoice prefix.") }),
  support: z.object({ hours, urgent_hours: hours, priority_hours: hours, priority_urgent_hours: hours }),
};
export async function refundPayment(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const amount = rupees(str(data, "amount")); if (!amount) return { error: "Enter an amount, for example 499 or 499.50." };
  const { data: refund, error } = await db.rpc("admin_request_refund", { p_refund: str(data, "refund"), p_payment: str(data, "payment"), p_amount: amount, p_reason: str(data, "reason") }); return error ? { error: errorMessage(error) } : pushRefund(refund);
}
export async function checkRefund(_: ActionState, data: FormData): Promise<ActionState> {
  const s = await getStaff(); if (!s.can("finance.refund")) return { error: errorMessage({ message: "FORBIDDEN" }) }; const { data: r } = await s.db.from("refunds").select("id").eq("id", str(data, "refund")).maybeSingle(); return r ? pushRefund(r.id) : { error: errorMessage({ message: "NOT_FOUND" }) };
}
async function pushRefund(id: string): Promise<ActionState> {
  const r = await sendRefund(id); revalidatePath("/admin", "layout"); if ("error" in r) return r; after(() => sendNotices()); return r.status === "failed" ? { error: "The gateway says this refund failed." } : { ok: r.status === "done" ? "Refunded." : "Sent. The gateway is still working on it." };
}
export async function saveStaffStep(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_save_setting", { p_key: "security", p_value: { staff_second_step: data.get("on") === "on" } }); return error ? { error: errorMessage(error) } : done("/admin", "Saved.");
}
export async function saveSetting(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const key = z.enum(["branding", "company", "billing", "support"]).parse(data.get("key")); const shape = settings[key];
  const r = shape.safeParse(Object.fromEntries(Object.keys(shape.shape).map((k) => [k, str(data, k)])));
  if (!r.success) return { error: r.error.issues[0]!.message };
  const { error } = await db.rpc("admin_save_setting", { p_key: key, p_value: r.data });
  if (error) return { error: errorMessage(error) }; updateTag(CATALOG_TAG); return done("/", "Saved.");
}
export async function saveProvider(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const key = str(data, "key");
  const micros = (k: string) => { const v = str(data, k); return /^\d{1,6}(\.\d{1,6})?$/.test(v) ? Math.round(Number(v) * 1e6) : null; };
  const input = micros("input_price"), output = micros("output_price"), budget = micros("budget"); const priority = Number(str(data, "priority"));
  if (input === null || output === null) return { error: "Enter prices as numbers, for example 0.5." };
  if ((str(data, "budget") && !budget) || (key !== "local" && !budget)) return { error: "Enter a daily budget above zero." };
  if (!Number.isInteger(priority) || priority < 1 || priority > 999) return { error: "Enter an order between 1 and 999." };
  const { error } = await db.rpc("admin_save_ai_provider", { p_key: key, p_enabled: data.get("enabled") === "on", p_model: str(data, "model"), p_priority: priority, p_input_price_micros: input, p_output_price_micros: output, p_daily_budget_micros: budget as number });
  return error ? { error: errorMessage(error) } : done("/admin/ai", "Saved. It applies to the next poster.");
}
export async function reviewPage(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const what = str(data, "do"), { error } = await db.rpc("review_landing_page", { p_page: str(data, "page"), p_do: what, p_note: str(data, "note") }); if (error) return { error: errorMessage(error) };
  after(() => sendNotices()); return done("/admin/pages", what === "take_down" ? "Taken down. We told the company why." : what === "allow" ? "They can publish it again." : "Closed. The page stays online.");
}
export async function fixError(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_fix_site_error", { p_fingerprint: str(data, "error") }); return error ? { error: errorMessage(error) } : done("/admin/system", "Removed from the list.");
}
export async function setAgent(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const on = str(data, "on") === "1", { error } = await db.rpc("admin_set_agent", { p_key: str(data, "key"), p_enabled: on });
  return error ? { error: errorMessage(error) } : done("/admin/agents", on ? "On." : "Off. Work already started will finish.");
}
export async function saveGuidance(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const id = str(data, "id") || null, { data: saved, error } = await db.rpc("admin_save_guidance", { p_id: id as string, p_version: Number(str(data, "version")) || 0, p_category: str(data, "category"), p_title: str(data, "title"), p_body: str(data, "body"), p_published: data.get("published") === "on", p_sort: Number(str(data, "sort")) || 100 });
  if (error) return { error: errorMessage(error) }; revalidatePath("/admin/knowledge", "layout"); if (id) return { ok: "Saved." }; redirect(`/admin/knowledge/${saved}`);
}
export async function deleteGuidance(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_delete_guidance", { p_id: str(data, "id") }); if (error) return { error: errorMessage(error) }; revalidatePath("/admin/knowledge", "layout"); redirect("/admin/knowledge");
}
export async function savePlaybook(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const id = str(data, "id") || null, { data: saved, error } = await db.rpc("admin_save_playbook", { p_id: id as string, p_version: Number(str(data, "version")) || 0, p_data: { category: str(data, "category"), kind: str(data, "kind"), title: str(data, "title"), body: str(data, "body"), source: str(data, "source"), source_date: str(data, "source_date"), sort: Number(str(data, "sort")) || 100, published: data.get("published") === "on" } });
  if (error) return { error: errorMessage(error) }; revalidatePath("/admin/playbooks", "layout"); if (id) return { ok: "Saved." }; redirect(`/admin/playbooks/${saved}`);
}
export async function deletePlaybook(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_delete_playbook", { p_id: str(data, "id") }); if (error) return { error: errorMessage(error) }; revalidatePath("/admin/playbooks", "layout"); redirect(`/admin/playbooks?for=${encodeURIComponent(str(data, "category"))}`);
}
export async function reviewAddress(_: ActionState, data: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const what = str(data, "do"), { error } = await db.rpc("admin_page_domain", { p_domain: str(data, "domain"), p_do: what, p_note: str(data, "note") }); if (error) return { error: errorMessage(error) };
  after(() => sendNotices()); return done("/admin/pages", what === "connected" ? "Marked as connected. We told the company." : what === "cleared" ? "Cleared." : what === "stop" ? "Stopped. We told the company why. Take it out of our hosting too if it shouldn’t come back." : "They can use it again. Mark it as connected to switch it on.");
}
