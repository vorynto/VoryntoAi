"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { errorMessage } from "@/lib/errors";
import { isHuman, NOT_HUMAN } from "@/lib/human";
import { withinRate } from "@/lib/request";
import { sendNotices } from "@/lib/send-notices";
import { serviceClient } from "@/lib/supabase/server";
import { consentText, getBooking, TOKEN, VISIT } from "./data";
const SLOW = { error: "Too many tries from this connection. Try again in an hour." }, CLOSED = { error: errorMessage({ message: "BOOKING_CLOSED" }) };
const time = (d: FormData) => { const t = String(d.get("time") ?? ""); return t.length < 40 && !Number.isNaN(Date.parse(t)) ? new Date(t).toISOString() : null; };
/* A visitor has no account, so these run as the server. The database checks again that the page is open and the time is free. */
export async function book(_: ActionState, d: FormData): Promise<ActionState> {
  const get = (k: string, n = 200) => String(d.get(k) ?? "").trim().slice(0, n), token = get("token"), at = time(d);
  if (!TOKEN.test(token) || d.get("website_url")) return CLOSED; // honeypot: people never see that field
  if (!at) return { error: "Choose a time first." }; if (d.get("consent") !== "on") return { error: errorMessage({ message: "CONSENT_REQUIRED" }) }; if (!get("phone")) return { error: "Enter your phone number." };
  if (!(await withinRate("booking", 20, 3600)) || !(await withinRate("booking-page", 200, 3600, token))) return SLOW; if (!(await isHuman(d))) return NOT_HUMAN;
  const g = await getBooking(token, null, null); if (!g?.open) return CLOSED;
  const utm = Object.fromEntries(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].map((k) => [k, get(k, 120)]).filter((x) => x[1]));
  const { data, error } = await serviceClient().rpc("book_appointment", { p_token: token, p_start: at, p_lead: { name: get("name", 120), phone: get("phone", 30), email: get("email", 254) }, p_note: get("note", 1000), p_consent: consentText(g), p_utm: utm });
  if (error) { if (error.message === "TIME_TAKEN") revalidatePath(`/book/${token}`); return /^(LIMIT_REACHED|FEATURE_LOCKED)/.test(error.message) ? CLOSED : { error: errorMessage(error) }; }
  after(() => sendNotices()); redirect(`/visit/${data}?new=1`);
}
/** Moves an appointment when a time comes with it, and cancels it otherwise. Whoever holds the link may do both. */
export async function changeVisit(_: ActionState, d: FormData): Promise<ActionState> {
  const visit = String(d.get("visit") ?? ""), moving = d.get("move") === "1", at = moving ? time(d) : null; if (!VISIT.test(visit)) return { error: errorMessage({ message: "VISIT_CLOSED" }) }; if (moving && !at) return { error: "Choose a time first." };
  if (!(await withinRate("visit", 30, 3600)) || !(await withinRate("visit-one", 20, 3600, visit))) return SLOW;
  const { error } = await serviceClient().rpc("change_visit", { p_visit: visit, p_start: at as string, p_reason: String(d.get("reason") ?? "").slice(0, 300) });
  if (error) { if (error.message === "TIME_TAKEN") revalidatePath(`/visit/${visit}`); return { error: errorMessage(error) }; }
  after(() => sendNotices()); revalidatePath(`/visit/${visit}`); redirect(`/visit/${visit}${moving ? "?moved=1" : ""}`);
}
