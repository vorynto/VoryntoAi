"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { clip } from "@vorynto/poster/copy";
import { ownWords, postBriefSchema } from "@vorynto/poster/post";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { fromIndia } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { getWorkspace } from "@/lib/session";

/* The database checks permission, brand access, quota, channel rules and approval state for every call here. */
const when = (d: FormData): { at: string | null } | { error: string } => { const v = str(d, "at"); if (!v) return { at: null }; const at = fromIndia(v); return at ? { at } : { error: "Enter a full date and time." }; };

export async function requestPost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); if (!brand) return { error: "Choose a brand." };
  const channels = data.getAll("channels").map(String); if (!channels.length) return { error: errorMessage({ message: "CHANNEL_REQUIRED" }) };
  const b = postBriefSchema.safeParse(Object.fromEntries(["message", "objective", "language", "audience", "offer", "when", "where", "phone", "website", "hashtags"].map((k) => [k, str(data, k)])));
  if (!b.success) return { error: b.error.issues[0]!.message };
  const t = when(data); if ("error" in t) return t;
  const { data: post, error } = await w.db.rpc("request_post", {
    p_tenant: w.tenant.id, p_brand: brand, p_post: id(data, "post") as string, p_title: str(data, "title").slice(0, 160) || clip(b.data.message.split(/[.!?।\n]/).find((x) => x.trim()) || b.data.message, 80),
    p_brief: b.data, p_channels: channels, p_captions: data.get("mode") === "ai" ? null : Object.fromEntries(channels.map((c) => [c, ownWords(c, b.data)])),
    p_design: id(data, "design") as string, p_asset: id(data, "asset") as string, p_scheduled_at: t.at as string, p_idempotency_key: id(data, "key") ?? randomUUID(),
  });
  if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/social/${post}`);
}
export async function cancelPost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_post", { p_post: str(data, "post") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Cancelled. It doesn’t use an AI credit." };
}
export async function savePost(slug: string, post: string, expected: string, v: { title: string; captions: Record<string, string>; design: string | null; asset: string | null }): Promise<{ error: string } | { version: string }> {
  const w = await getWorkspace(slug); const title = v.title.trim().slice(0, 160); if (!title) return { error: "Give the post a name." };
  const { data, error } = await w.db.rpc("save_post", { p_post: post, p_expected: expected, p_title: title, p_captions: v.captions, p_design: v.design as string, p_asset: v.asset as string });
  if (error) return { error: errorMessage(error) }; return { version: data }; // The editor refreshes the page itself, once it knows this version is its own.
}
export async function schedulePost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const t = data.get("clear") ? { at: null } : when(data); if ("error" in t) return t; if (!t.at && !data.get("clear")) return { error: "Choose a date and time." };
  const { error } = await w.db.rpc("schedule_post", { p_post: str(data, "post"), p_at: t.at as string });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: t.at ? "Date saved." : "Date removed." };
}
export async function submitPost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("submit_post", { p_post: str(data, "post"), p_version: str(data, "version"), p_note: str(data, "note").slice(0, 1000) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Sent for approval." };
}
export async function recordDelivery(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const url = str(data, "url"); if (url && !/^https?:\/\/\S+$/.test(url)) return { error: "Paste the full link, starting with https://" };
  const { error } = await w.db.rpc("record_delivery", { p_post: str(data, "post"), p_channel: str(data, "channel"), p_status: str(data, "status"), p_url: url });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function archivePost(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("archive_post", { p_post: str(data, "post") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/social`);
}
/* ---- automatic posting ---- */
export async function startPractice(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); const { error } = await w.db.rpc("start_social_practice", { p_tenant: w.tenant.id, p_brand: str(data, "brand") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Practice is on." }; }
export async function setAccount(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); const on = str(data, "on") === "yes"; const { error } = await w.db.rpc("set_social_account", { p_account: str(data, "account"), p_on: on }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: on ? "Switched on." : "Switched off." }; }
export async function removeAccount(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); const { error } = await w.db.rpc("remove_social_account", { p_account: str(data, "account") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined; }
export async function sendNow(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); const { error } = await w.db.rpc("send_post_now", { p_post: str(data, "post"), p_channel: str(data, "channel") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined; }
export async function saveAutopilot(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data), brand = id(data, "brand"), time = str(data, "time"), days = data.getAll("weekdays").map(Number), on = str(data, "on") === "yes"; if (!brand) return { error: "Choose a brand." };
  if (!/^\d{2}:\d{2}$/.test(time)) return { error: "Enter a time." }; if (!days.length) return { error: "Tick at least one day of the week." };
  const { error } = await w.db.rpc("save_autopilot", { p_tenant: w.tenant.id, p_brand: brand, p_about: str(data, "about"), p_weekdays: days, p_time: time, p_channels: data.getAll("channels").map(String), p_language: str(data, "language"),
    p_details: { phone: str(data, "phone"), website: str(data, "website"), hashtags: str(data, "hashtags") }, p_photos: data.get("photos") === "on", p_approves: str(data, "approves") === "yes", p_blocked: str(data, "blocked").split(/[,\n]/), p_on: on });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: on ? "Autopilot is on. It makes its first plan in a few minutes." : "Saved." };
}
export async function stopAutopilot(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data), { data: r, error } = await w.db.rpc("stop_autopilot", { p_tenant: w.tenant.id, p_brand: id(data, "brand") as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug);
  const n = (r as { returned: number }).returned; return { ok: n ? `Stopped. ${n === 1 ? "One approved post is a draft" : `${n} approved posts are drafts`} again.` : "Stopped." };
}
