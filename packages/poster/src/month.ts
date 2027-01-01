import { z } from "zod";
import { clip } from "./copy.ts";
import type { Objective } from "./model.ts";
import { FESTIVAL } from "./plan.ts";
import { postBriefSchema } from "./post.ts";

/** One day of a month plan. An empty message means nobody has said what it's about yet. */
export type PlannedPost = { title: string; message: string; objective: Objective; offer: string };
export const plannedPost = z.object({ title: z.string().trim().max(160), message: postBriefSchema.shape.message, objective: postBriefSchema.shape.objective, offer: postBriefSchema.shape.offer });
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type MonthInput = { about: string; days: string[]; calendar: { title: string; from: string; to: string }[]; recent: string[] };
export type Known = { sells?: string; strengths?: string; facts: { title: string; body: string }[] };
export const EMPTY: PlannedPost = { title: "", message: "", objective: "awareness", offer: "" };

const sentences = (s: string) => s.split(/(?<=[.!?।])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length >= 5);
const add = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * A month without AI: the team's own campaigns and events on their days, then one thing the company has already written about itself per post.
 * Nothing is made up and nothing is said twice, so later days can be left for a person to fill in.
 */
export function monthByRules(m: MonthInput, known: Known): PlannedPost[] {
  const out: PlannedPost[] = m.days.map(() => ({ ...EMPTY })); const used = new Set(m.recent.map((r) => r.toLowerCase()));
  const idea = (title: string, message: string, objective: Objective): PlannedPost | null => { const key = title.toLowerCase(); if (used.has(key) || message.trim().length < 5) return null; used.add(key); return { title, message: clip(message, 1000), objective, offer: "" }; };
  for (const e of m.calendar) {
    // The last posting day on or before the event, within a week of it. Otherwise the first one while it runs.
    let n = m.days.findLastIndex((d, i) => d <= e.from && d >= add(e.from, -7) && !out[i]!.message); if (n < 0) n = m.days.findIndex((d, i) => d >= e.from && d <= e.to && !out[i]!.message);
    if (n >= 0) out[n] = idea(clip(e.title, 160), e.title, FESTIVAL.test(e.title) ? "festival" : "event") ?? out[n]!;
  }
  const own: [string, Objective][] = [...sentences(m.about).map((s): [string, Objective] => [s, "awareness"]), ...sentences(known.sells ?? "").map((s): [string, Objective] => [s, "product"]), ...sentences(known.strengths ?? "").map((s): [string, Objective] => [s, "awareness"])];
  const ideas = [...own.map(([s, o]) => () => idea(clip(s, 80), s, o)), ...known.facts.map((f) => () => idea(clip(f.title, 160), `${f.title}: ${f.body}`, "product"))];
  for (let i = 0; i < out.length; i++) while (!out[i]!.message && ideas.length) out[i] = ideas.shift()!() ?? out[i]!;
  return out;
}
