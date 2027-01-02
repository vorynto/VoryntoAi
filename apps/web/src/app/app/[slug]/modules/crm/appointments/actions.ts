"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { readHours } from "@/lib/appointments";
import { fromIndia, isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { sendNotices } from "@/lib/send-notices";
/* The database checks permission, whether the person is free, and what may still change. */
const WHEN = { error: "Choose a date and time." };
export async function bookVisit(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), at = fromIndia(str(d, "at")); if (!at) return WHEN;
  const { error } = await w.db.rpc("create_appointment", { p_lead: str(d, "lead"), p_title: str(d, "title"), p_start: at, p_minutes: Number(str(d, "minutes")), p_host: id(d, "host") as string, p_place_kind: str(d, "place_kind"), p_place: str(d, "place"), p_note: str(d, "visit_note"), p_tell: d.get("tell") === "on" });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Booked." };
}
export async function moveVisit(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), at = fromIndia(str(d, "at")); if (!at) return WHEN;
  const { error } = await w.db.rpc("move_appointment", { p_visit: str(d, "visit"), p_start: at, p_minutes: Number(str(d, "minutes")), p_host: id(d, "host") as string });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function cancelVisit(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("cancel_appointment", { p_visit: str(d, "visit"), p_reason: str(d, "reason") });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Cancelled." };
}
export async function finishVisit(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("finish_appointment", { p_visit: str(d, "visit"), p_came: str(d, "came") === "yes", p_note: str(d, "what").slice(0, 2000) });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function savePage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), page = id(d, "page"), brand = id(d, "brand"); if (!page && !brand) return { error: "Choose a brand." }; if (!str(d, "title")) return { error: "Give the page a heading." };
  const fields = { ...Object.fromEntries(["title", "intro", "minutes", "gap_minutes", "place_kind", "place", "notice_hours", "days_ahead", "stage"].map((k) => [k, str(d, k)])), hours: readHours((k) => str(d, k)), open: !page || d.get("open") === "on" };
  const { error } = await w.db.rpc("save_booking_page", { p_tenant: w.tenant.id, p_page: page as string, p_brand: brand as string, p_fields: fields, p_hosts: d.getAll("hosts").map(String) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); if (!page) redirect(`/app/${w.tenant.slug}/modules/crm/appointments/pages`); return { ok: "Saved." };
}
export async function deletePage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_booking_page", { p_page: str(d, "page") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Deleted." };
}
export async function addDaysOff(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), from = str(d, "from"), to = str(d, "to") || from; if (!isDay(from) || !isDay(to)) return { error: "Choose the first day." };
  const { data, error } = await w.db.rpc("add_days_off", { p_tenant: w.tenant.id, p_user: id(d, "who") as string, p_from: from, p_to: to, p_reason: str(d, "reason") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: data ? `Added. ${data === 1 ? "One appointment is" : `${data} appointments are`} already booked then. Move or cancel ${data === 1 ? "it" : "them"} yourself.` : "Added." };
}
export async function deleteDaysOff(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_days_off", { p_id: str(d, "off") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Removed." };
}
