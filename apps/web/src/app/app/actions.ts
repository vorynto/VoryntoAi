"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { CATEGORIES, GSTIN, STATES } from "@/lib/content/places";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
import { isInterval } from "@/lib/format";
import { runAutopay } from "@/lib/payments/autopay";
import { getWorkspace } from "@/lib/session";
import { BUCKET, prepareImage, UploadError } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";

/*
 * These actions run as the signed-in user. Permission, brand access, subscription state and limits are all
 * enforced by the database, so a forged request fails there no matter what the page showed.
 */
const ws = (data: FormData) => getWorkspace(String(data.get("slug")));
const text = (max: number) => z.string().trim().max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const website = text(200).refine((v) => !v || /^https?:\/\/[^\s]+\.[^\s]+$/.test(v), "Enter the website with https://, or leave it blank.");
const refresh = (slug: string) => revalidatePath(`/app/${slug}`, "layout");
const str = (d: FormData, k: string) => String(d.get(k) ?? "");

export async function createBrand(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data);
  const r = z.object({ name: text(120).min(1, "Enter a brand name."), website }).safeParse({ name: str(data, "name"), website: str(data, "website") });
  if (!r.success) return { error: r.error.issues[0]!.message };
  const { error } = await w.db.from("brands").insert({ tenant_id: w.tenant.id, name: r.data.name, website: r.data.website || null });
  if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); return { ok: `${r.data.name} added.` };
}
export async function updateBrand(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data);
  const r = z.object({ name: text(120).min(1, "Enter a brand name."), website, description: text(2000), tone_of_voice: text(1000), primary_color: color, secondary_color: color, sells: text(1000), audience: text(1000), strengths: text(1000), words_to_use: text(500), words_to_avoid: text(500), rules: text(1000) })
    .safeParse(Object.fromEntries(["name", "website", "description", "tone_of_voice", "primary_color", "secondary_color", "sells", "audience", "strengths", "words_to_use", "words_to_avoid", "rules"].map((k) => [k, str(data, k)])));
  if (!r.success) return { error: r.error.issues[0]!.message };
  const sent = Object.fromEntries(Object.entries(r.data).filter(([k]) => data.has(k))); // a form without a field leaves it alone
  const { data: rows, error } = await w.db.from("brands").update({ ...sent, website: r.data.website || null }).eq("id", str(data, "id")).eq("tenant_id", w.tenant.id).select("id");
  if (error || !rows?.length) return { error: errorMessage(error ?? { code: "42501" }) };
  refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function setArchived(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const table = data.get("table") === "projects" ? "projects" : "brands"; const status = data.get("status") === "archived" ? "archived" : "active";
  const { data: rows, error } = await w.db.from(table).update({ status }).eq("id", str(data, "id")).eq("tenant_id", w.tenant.id).select("id");
  if (error || !rows?.length) return { error: errorMessage(error ?? { code: "42501" }) };
  refresh(w.tenant.slug); return { ok: status === "archived" ? "Archived. It no longer counts towards your limit." : "Restored." };
}
export async function createProject(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const name = str(data, "name").trim();
  if (!name || name.length > 120) return { error: "Enter a project name." };
  const { error } = await w.db.from("projects").insert({ tenant_id: w.tenant.id, brand_id: str(data, "brand"), name, description: str(data, "description").slice(0, 2000) });
  if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); return { ok: `${name} added.` };
}

const brandScope = (data: FormData) => (data.get("scope") === "some" ? data.getAll("brands").map(String) : undefined);
export async function inviteMember(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const email = z.email().safeParse(str(data, "email").trim()); const brands = brandScope(data);
  if (!email.success) return { error: "Enter a valid email address." };
  if (!data.get("role")) return { error: "Choose a role." };
  if (brands && !brands.length) return { error: "Choose at least one brand, or give access to all brands." };
  const { error } = await w.db.rpc("invite_member", { p_tenant: w.tenant.id, p_email: email.data, p_role: str(data, "role"), p_brand_ids: brands });
  if (error) return { error: errorMessage(error) };
  after(() => dispatchEmails()); refresh(w.tenant.slug); return { ok: `Invitation sent to ${email.data}.` };
}
export async function revokeInvitation(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("revoke_invitation", { p_invitation: str(data, "id") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Invitation withdrawn." };
}
export async function updateMember(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brands = brandScope(data);
  if (brands && !brands.length) return { error: "Choose at least one brand, or give access to all brands." };
  const { error } = await w.db.rpc("update_member", { p_tenant: w.tenant.id, p_membership: str(data, "id"), p_role: str(data, "role"), p_status: data.get("status") === "disabled" ? "disabled" : "active", p_brand_ids: brands });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Access updated." };
}
export async function saveRole(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const name = str(data, "name").trim();
  if (name.length < 2 || name.length > 60) return { error: "Enter a role name of 2 to 60 characters." };
  const { error } = await w.db.rpc("save_role", { p_tenant: w.tenant.id, p_role: (str(data, "id") || null) as string, p_name: name, p_permissions: data.getAll("permissions").map(String) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: `${name} saved.` };
}
export async function deleteRole(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("delete_role", { p_tenant: w.tenant.id, p_role: str(data, "id") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Role deleted." };
}

export async function saveCompany(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data);
  const r = z.object({ name: text(120).min(2, "Enter your company name."), business_category: z.enum(CATEGORIES, "Choose a business category."), state: z.enum(STATES, "Choose your state."), city: text(80), website, gstin: text(15).toUpperCase().refine((v) => !v || GSTIN.test(v), "That GSTIN isn’t in the right format.") })
    .safeParse(Object.fromEntries(["name", "business_category", "state", "city", "website", "gstin"].map((k) => [k, str(data, k)])));
  if (!r.success) return { error: r.error.issues[0]!.message };
  const { error } = await w.db.rpc("update_company", { p_tenant: w.tenant.id, p_company: r.data });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function saveStepRule(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("set_second_step_rule", { p_tenant: w.tenant.id, p_on: data.get("on") === "on" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function saveProfile(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data);
  const keys = ["description", "offerings", "audience", "locations", "objectives", "monthly_budget", "languages", "competitors", "differentiators", "social_profiles"] as const;
  const profile = Object.fromEntries(keys.map((k) => [k, str(data, k).trim().slice(0, 4000)]));
  if (!profile.description || !profile.audience) return { error: "Describe the business and who you sell to. The rest can wait." };
  const { error } = await w.db.rpc("update_company", { p_tenant: w.tenant.id, p_company: {}, p_profile: profile });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}`);
}

export async function requestUpgrade(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("request_upgrade", { p_tenant: w.tenant.id, p_feature: str(data, "feature") });
  if (error) return { error: errorMessage(error) }; after(() => dispatchEmails()); return { ok: "We’ve asked your company owner by email." };
}
export async function scheduleChange(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const interval = data.get("interval"); if (!isInterval(interval)) return { error: "Choose a billing period." };
  const { error } = await w.db.rpc("schedule_plan_change", { p_tenant: w.tenant.id, p_version: str(data, "version"), p_interval: interval });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Scheduled for your next renewal. Nothing changes until then." };
}
export async function clearScheduled(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("clear_scheduled_change", { p_tenant: w.tenant.id });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "You’ll stay on your current plan." };
}
export async function setCancellation(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const cancel = data.get("cancel") === "1"; const { error } = await w.db.rpc("set_cancel_at_period_end", { p_tenant: w.tenant.id, p_cancel: cancel });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: cancel ? "Cancelled. You keep access until the period ends." : "Your subscription will continue." };
}
export async function stopAutopay(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("stop_autopay", { p_tenant: w.tenant.id });
  if (error) return { error: errorMessage(error) }; after(async () => { await runAutopay(); await dispatchEmails(); }); refresh(w.tenant.slug); return { ok: "Automatic renewal is off. Nothing more will be charged by itself." };
}
export async function cancelAddon(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_addon", { p_subscription_addon: str(data, "id") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "It won’t renew. You keep it until the period ends." };
}
export async function saveLook(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data), file = data.get("logo"), files = serviceClient().storage.from(BUCKET); if (!w.can("settings.manage") || !w.feature("white_label")?.has_access) return { error: "You can’t change this." };
  let logo: string | null = data.get("no_logo") ? "" : null;
  if (file instanceof File && file.size) {
    try { const img = await prepareImage(file, "logo"); logo = `${w.tenant.id}/look/${crypto.randomUUID()}.png`; const up = await files.upload(logo, img.data, { contentType: img.mime }); if (up.error) return { error: "We couldn’t save the logo. Try again." }; } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  }
  const { data: old, error } = await w.db.rpc("save_look", { p_tenant: w.tenant.id, p_name: str(data, "name"), p_colour: str(data, "colour"), p_logo: logo as string, p_on: data.get("on") === "on" });
  if (error) { if (logo) await files.remove([logo]); return { error: errorMessage(error) }; } if (old) await files.remove([old]); refresh(w.tenant.slug); return { ok: "Saved." };
}
