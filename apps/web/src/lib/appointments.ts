import type { Tone } from "@/components/ui";
import { clock, dayName, indiaDay } from "./calendar";
/* Words for appointments. Who may book what, and when, is decided in the database. */
export const PLACES = { visit: "They come to you", phone: "You call them", video: "Video call", customer: "You go to them" } as const;
export type Hours = { day: number; from: string; to: string };
export const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** Where it happens, as the customer reads it. */
export const whereFor = (kind: string, place: string) => (kind === "visit" ? place : kind === "phone" ? `By phone${place ? `. ${place}` : ". We’ll call the number you gave."}` : kind === "video" ? `Video call${place ? `: ${place}` : ". We’ll send you the link."}` : `At your place${place ? `. ${place}` : ""}`);
/** "Tuesday, 5 January 2027, 10:30 am" */
export const whenLong = (t: string) => { const day = indiaDay(t); return `${dayName(day)} ${day.slice(0, 4)}, ${clock(t)}`; };
export function visitState(a: { status: string; starts_at: string }, now = Date.now()): { label: string; tone: Tone; ask: boolean } {
  if (a.status === "booked") return Date.parse(a.starts_at) > now ? { label: "Booked", tone: "neutral", ask: false } : { label: "Did they come?", tone: "warn", ask: true };
  return a.status === "came" ? { label: "Came", tone: "good", ask: false } : a.status === "missed" ? { label: "Didn’t come", tone: "danger", ask: false } : { label: "Cancelled", tone: "neutral", ask: false };
}
/** The opening hours typed into the form: up to two openings a day. Half an opening is passed on, so the database can refuse it. */
export const readHours = (get: (k: string) => string): Hours[] => WEEK.flatMap((_, i) => ["a", "b"].map((n) => ({ day: i + 1, from: get(`${n}-from-${i + 1}`), to: get(`${n}-to-${i + 1}`) })).filter((h) => h.from || h.to));
const text = (v: string) => v.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
const stamp = (t: string) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
/** A file that phones and computers add to their own calendar. Lines are kept under the format's limit of 75 bytes. */
export function calendarFile(v: { id: string; title: string; brand: string; starts_at: string; ends_at: string; where: string; url: string }, now = new Date()): string {
  const fold = (line: string) => { const out: string[] = []; let part = "", size = 0; for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 74) { out.push(part); part = " "; size = 1; } part += c; size += n; } return [...out, part].join("\r\n"); };
  return [["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Appointments//EN", "BEGIN:VEVENT", `UID:${v.id}@appointments`, `DTSTAMP:${stamp(now.toISOString())}`, `DTSTART:${stamp(v.starts_at)}`, `DTEND:${stamp(v.ends_at)}`, `SUMMARY:${text(`${v.title} with ${v.brand}`)}`, `LOCATION:${text(v.where)}`, `DESCRIPTION:${text(`To move or cancel it: ${v.url}`)}`, "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n"), ""].join("\r\n");
}
