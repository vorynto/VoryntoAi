import "server-only";
import { cache } from "react";
import { serviceClient } from "@/lib/supabase/server";
export type Day = { day: string; times: string[] };
type Look = { title: string; place_kind: string; place: string; brand: string; company: string; website: string | null; color: string | null };
export type BookingPage = Look & { open: boolean; intro: string; minutes: number; from: string | null; today: string; last: string; days: Day[] };
export type Visit = Look & { id: string; status: string; cancelled_by: string | null; starts_at: string; ends_at: string; email: boolean; can_cancel: boolean; page: string | null };
export const TOKEN = /^[0-9a-f]{24}$/, VISIT = /^[0-9a-f]{36}$/;
/** A booking page with a week of free times. Visitors have no account, so this runs as the server. */
export const getBooking = cache(async (token: string, from: string | null, visit: string | null) => {
  if (!TOKEN.test(token)) return null; const { data, error } = await serviceClient().rpc("get_booking_page", { p_token: token, p_from: from as string, p_visit: visit as string }); if (error) throw new Error(error.message); return data as unknown as BookingPage | null;
});
/** One appointment, for whoever holds its link. */
export const getVisit = cache(async (token: string) => {
  if (!VISIT.test(token)) return null; const { data, error } = await serviceClient().rpc("get_visit", { p_visit: token }); if (error) throw new Error(error.message); return data as unknown as Visit | null;
});
/** Shown beside the box, and saved with the booking. */
export const consentText = (f: { brand: string; company: string }) => `I agree that ${f.brand}${f.company !== f.brand ? ` (${f.company})` : ""} may call, message or email me about this appointment.`;
