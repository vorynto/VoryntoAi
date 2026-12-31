"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { AD_LIMITS, adBriefSchema, adContentSchema, isAdPlatform, lines, ownAdWords, type AdContent } from "@vorynto/poster/ads";
import { clip } from "@vorynto/poster/copy";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { toPaise } from "@/lib/leads";

/* The database checks permission, brand access, limits and approval state for every call here. */
const count = (s: string) => { const t = s.replace(/[,\s]/g, ""); return /^\d{1,12}$/.test(t) ? Number(t) : null; };

/** Makes a plan, or changes its settings. The words are only replaced when they ask for new ones. */
export async function saveAdPlan(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const platform = str(data, "platform"), brand = id(data, "brand"), plan = id(data, "plan"), mode = str(data, "mode"); if (!isAdPlatform(platform)) return { error: errorMessage({ message: "INVALID_AD" }) }; if (!brand) return { error: "Choose a brand." };
  const b = adBriefSchema.safeParse(Object.fromEntries(["about", "offer", "audience", "language"].map((k) => [k, str(data, k)]))); if (!b.success) return { error: b.error.issues[0]!.message };
  const daily = Number(toPaise(str(data, "daily"))), target = toPaise(str(data, "target")); if (!daily) return { error: "Enter the daily budget as an amount in rupees." }; if (target === undefined) return { error: "Enter what a result is worth as an amount in rupees, or leave it empty." };
  const [from, to] = [str(data, "from"), str(data, "to")]; if (!isDay(from) || !isDay(to)) return { error: errorMessage({ message: "INVALID_AD_DATES" }) };
  const age = (k: string) => { const n = count(str(data, k)); return n && n >= 13 && n <= 65 ? n : null; }; const [youngest, oldest] = [age("youngest"), age("oldest")]; if (youngest && oldest && oldest < youngest) return { error: "The oldest age is lower than the youngest." };
  const details = { places: str(data, "places").slice(0, 200), ...(platform === "meta_ads" ? { youngest, oldest, interests: str(data, "interests").slice(0, 300) } : {}) };
  let content: AdContent;
  if (plan) { const { data: p } = await w.db.from("ad_plans").select("content").eq("id", plan).eq("tenant_id", w.tenant.id).maybeSingle(); if (!p) return { error: errorMessage({ message: "NOT_FOUND" }) }; content = adContentSchema.parse(p.content); }
  else { const { data: x } = await w.db.from("brands").select("name").eq("id", brand).eq("tenant_id", w.tenant.id).maybeSingle(); content = ownAdWords(platform, b.data, x?.name ?? ""); }
  const { data: saved, error } = await w.db.rpc("save_ad_plan", {
    p_tenant: w.tenant.id, p_plan: plan as string, p_expected: id(data, "revision") as string, p_brand: brand, p_platform: platform, p_name: str(data, "name").slice(0, 120) || clip(b.data.about.split(/[.!?।\n]/).find((x) => x.trim()) || b.data.about, 80), p_goal: str(data, "goal"), p_url: str(data, "url"),
    p_daily_budget_minor: daily, p_target_cost_minor: (target ? Number(target) : null) as number, p_from: from, p_to: to, p_details: details, p_brief: b.data, p_content: content, p_design: id(data, "design") as string, p_write: mode === "ai", p_idempotency_key: id(data, "key") ?? randomUUID(),
  });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/${platform}/${saved}`);
}
export async function saveAdWords(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: p } = await w.db.from("ad_plans").select("*").eq("id", str(data, "plan")).eq("tenant_id", w.tenant.id).maybeSingle(); if (!p || !isAdPlatform(p.platform)) return { error: errorMessage({ message: "NOT_FOUND" }) };
  const content: AdContent = { headlines: lines(str(data, "headlines")), texts: data.getAll("text").map((t) => String(t).replace(/\r\n/g, "\n").trim()).filter(Boolean), keywords: lines(str(data, "keywords")), negatives: lines(str(data, "negatives")) };
  if (content.headlines.length > AD_LIMITS[p.platform].headlines) return { error: `Keep up to ${AD_LIMITS[p.platform].headlines} headlines.` };
  const { error } = await w.db.rpc("save_ad_plan", { p_tenant: w.tenant.id, p_plan: p.id, p_expected: str(data, "revision"), p_brand: p.brand_id, p_platform: p.platform, p_name: p.name, p_goal: p.goal, p_url: p.url, p_daily_budget_minor: p.daily_budget_minor, p_target_cost_minor: p.target_cost_minor as number,
    p_from: p.from_day, p_to: p.to_day, p_details: p.details, p_brief: p.brief, p_content: content, p_design: p.design_id as string, p_write: false, p_idempotency_key: randomUUID() });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function submitAdPlan(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("submit_ad_plan", { p_plan: str(data, "plan"), p_revision: str(data, "revision"), p_note: str(data, "note").slice(0, 1000) }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Sent for approval." };
}
export async function cancelAdWriting(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_ad_writing", { p_plan: str(data, "plan") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Cancelled. It doesn’t use an AI credit." };
}
export async function recordRunning(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("record_ad_running", { p_plan: str(data, "plan"), p_running: str(data, "running") === "yes" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function archiveAdPlan(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const platform = str(data, "platform"); const { error } = await w.db.rpc("archive_ad_plan", { p_plan: str(data, "plan") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/${isAdPlatform(platform) ? platform : "meta_ads"}`);
}
export async function saveAdResults(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const amount = Number(toPaise(str(data, "amount"))); if (!amount) return { error: "Enter the amount spent in rupees." };
  const [from, to] = [str(data, "from"), str(data, "to")]; if (!isDay(from) || !isDay(to)) return { error: errorMessage({ message: "INVALID_SPEND_DATES" }) }; const [shown, clicks, results] = ["impressions", "clicks", "results"].map((k) => count(str(data, k))); if (shown == null || clicks == null || results == null) return { error: "Enter whole numbers for times shown, clicks and results. Use 0 if there were none." };
  const { error } = await w.db.rpc("save_ad_results", { p_plan: str(data, "plan"), p_entry: id(data, "entry") as string, p_from: from, p_to: to, p_amount_minor: amount, p_impressions: shown, p_clicks: clicks, p_results: results });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function deleteAdResults(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("delete_ad_results", { p_plan: str(data, "plan"), p_entry: str(data, "entry") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
