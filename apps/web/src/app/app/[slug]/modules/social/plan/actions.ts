"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { LANGUAGES } from "@vorynto/poster/model";
import { plannedPost } from "@vorynto/poster/month";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { fromIndia, isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";

/* The database checks permission, brand access, days, allowances and version for every call here. */
const version = (d: FormData) => Number(str(d, "version")) || 0;
export async function requestPlan(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); if (!brand) return { error: "Choose a brand." };
  const from = str(data, "from"), to = str(data, "to"), time = str(data, "time"), language = str(data, "language"); if (!isDay(from) || !isDay(to) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Enter the first day, the last day and a time." };
  const weekdays = data.getAll("weekdays").map(Number); if (!weekdays.length) return { error: "Tick at least one day of the week." }; if (!Object.hasOwn(LANGUAGES, language)) return { error: "Choose a language." };
  const { data: plan, error } = await w.db.rpc("request_post_plan", { p_tenant: w.tenant.id, p_brand: brand, p_about: str(data, "about"), p_from: from, p_to: to, p_weekdays: weekdays, p_time: time, p_channels: data.getAll("channels").map(String), p_language: language,
    p_details: { phone: str(data, "phone"), website: str(data, "website"), hashtags: str(data, "hashtags") }, p_idempotency_key: id(data, "key") ?? randomUUID() });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/social/plan/${plan}`);
}
export async function savePlanPost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const p = plannedPost.safeParse({ title: str(data, "title"), message: str(data, "message"), objective: str(data, "objective"), offer: str(data, "offer") }); if (!p.success) return { error: p.error.issues[0]!.message };
  const at = fromIndia(str(data, "at")); if (!at) return { error: "Enter a full date and time." };
  const { error } = await w.db.rpc("save_plan_post", { p_item: str(data, "item"), p_version: version(data), p_title: p.data.title, p_message: p.data.message, p_objective: p.data.objective, p_offer: p.data.offer, p_at: at });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function skipPlanPost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("skip_plan_post", { p_item: str(data, "item"), p_version: version(data), p_skip: str(data, "skip") === "yes" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function approvePlan(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: r, error } = await w.db.rpc("approve_post_plan", { p_plan: str(data, "plan"), p_version: version(data) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); const { started, problems } = r as { started: number; problems: number }; const made = `${started} ${started === 1 ? "post is" : "posts are"} on the calendar.`;
  return problems ? { error: `${started ? `${made} ` : ""}${problems === 1 ? "One couldn’t be made. See why next to it." : `${problems} couldn’t be made. See why next to each one.`}` } : { ok: made };
}
export async function cancelPlan(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_post_plan", { p_plan: str(data, "plan") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Cancelled." };
}
