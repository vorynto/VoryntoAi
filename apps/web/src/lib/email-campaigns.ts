import type { Tone } from "@/components/ui";
import { errorMessage } from "./errors";
/* Words for marketing emails. What may be sent, and to whom, is decided in the database. */
export const EMAIL_STATUS: Record<string, [string, Tone]> = {
  draft: ["Draft", "neutral"], writing: ["Being written", "neutral"], in_review: ["In review", "warn"], changes_requested: ["Changes needed", "warn"], approved: ["Approved", "good"],
  scheduled: ["Scheduled", "good"], sending: ["Sending", "good"], paused: ["Paused", "warn"], sent: ["Sent", "good"], cancelled: ["Stopped", "neutral"],
};
export const emailState = (s: string) => { const [label, tone] = EMAIL_STATUS[s] ?? [s, "neutral" as Tone]; return { label, tone }; };
/** Emails that can still be changed. */
export const EDITABLE = ["draft", "in_review", "changes_requested", "approved"];
const why: Record<string, string> = {
  too_many_bounces: "Many addresses couldn’t receive it, so we stopped. Check where these addresses came from. They’ve been taken off the list. Continue only if the rest are people who agreed.",
  too_many_complaints: "Several people marked it as spam, so we stopped. They’ve been taken off the list. Continue only if everyone left on it agreed to hear from you.",
  subscription_inactive: "The workspace’s subscription stopped. Renew it, then continue.", too_old: "It waited a week without finishing, so it was stopped.",
};
export const whyPaused = (f: string | null) => (f ? why[f] ?? errorMessage({ message: f }) : "Someone on your team paused it.");
export type Totals = { people: number; sent: number; waiting: number; bounced: number; failed: number; skipped: number; clicked: number; stopped: number };
export const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 1000) / 10}%` : "—");
/** Names and addresses from lines such as "Priya, priya@example.com" or "priya@example.com". */
export function readPeople(text: string): { email: string; name: string }[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const email = l.match(/[^\s@<>",;]+@[^\s@<>",;]+/)?.[0] ?? l; return { email, name: l === email ? "" : l.replace(email, "").replace(/[<>",;]+/g, " ").replace(/\s+/g, " ").trim() }; });
}
/** The columns of a CSV file that hold addresses and names. */
export function peopleColumns(header: string[], first: string[]): { email: number; name: number } {
  const email = header.findIndex((h) => /e-?mail/i.test(h)); return { email: email >= 0 ? email : first.findIndex((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())), name: header.findIndex((h) => /^(full |first |customer )?name$/i.test(h.trim())) };
}
