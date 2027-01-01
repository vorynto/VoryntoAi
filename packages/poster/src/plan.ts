import { z } from "zod";
import { briefSchema, format, LANGUAGES, type Language, type Objective } from "./model.ts";
import { clip } from "./copy.ts";
import { postBriefSchema } from "./post.ts";

/** What a plan can hold. Nothing here does anything: a person approves the plan, and the database runs each step with that person's rights. */
export const STEP_KINDS = { poster: "Poster", post: "Social post", task: "Task", calendar: "Calendar entry", site_check: "Website check" } as const;
export type StepKind = keyof typeof STEP_KINDS;
export const ELSEWHERE = ["ads", "video", "whatsapp", "voice", "email", "landing_page", "leads", "report"] as const;
export type Elsewhere = (typeof ELSEWHERE)[number];
export const CHANNEL_KEYS = ["instagram", "facebook", "linkedin", "x", "whatsapp"] as const;
export const CALENDAR_KINDS = ["campaign", "event", "meeting", "deadline"] as const;
export type PlanStep = { kind: StepKind; title: string; details: Record<string, unknown> };
export type Plan = { steps: PlanStep[]; elsewhere: Elsewhere[] };
export const MAX_STEPS = 10;

const DAY = 86_400_000;
export const realDay = (d: string) => { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d; };
const day = z.string().refine(realDay, "Choose a real date.");
export const stepDetails = {
  poster: z.object({ format: z.string().refine((f) => Boolean(format(f)), "Choose a size."), brief: briefSchema }),
  post: z.object({ brief: postBriefSchema, channels: z.array(z.enum(CHANNEL_KEYS)).min(1, "Choose at least one channel."), at: z.iso.datetime().nullable() }),
  task: z.object({ details: z.string().trim().max(2000, "Keep the details under 2,000 characters."), priority: z.enum(["low", "normal", "high"]), due: day.nullable() }),
  calendar: z.object({ kind: z.enum(CALENDAR_KINDS), notes: z.string().trim().max(2000, "Keep the notes under 2,000 characters."), from: day, to: day }),
  site_check: z.object({}),
} as const;

type Words = { title: string; message: string; objective: Objective; language: Language; audience?: string; offer?: string; when?: string; where?: string; phone?: string; website?: string };
/* A step whose message is empty can be saved but not run. The page asks for it. */
export const posterStep = (w: Words, size: string): PlanStep => ({ kind: "poster", title: clip(w.title, 80) || "Poster", details: { format: format(size) ? size : "instagram_square", brief: {
  message: clip(w.message, 600), objective: w.objective, style: "bold", language: w.language, audience: clip(w.audience ?? "", 200), headline: "", points: [],
  offer: fit(w.offer, 40), when: fit(w.when, 80), where: fit(w.where, 120), phone: fit(w.phone, 40), website: fit(w.website, 80), cta: "", terms: "", photoId: null, showLogo: true } } });
export const postStep = (w: Words, channels: string[], at: string | null): PlanStep => { const c = CHANNEL_KEYS.filter((k) => channels.includes(k)); return { kind: "post", title: clip(w.title, 160) || "Post", details: { channels: c.length ? c : ["instagram", "facebook"], at, brief: {
  message: clip(w.message, 1000), objective: w.objective, language: w.language, audience: clip(w.audience ?? "", 200),
  offer: fit(w.offer, 80), when: fit(w.when, 80), where: fit(w.where, 120), phone: fit(w.phone, 40), website: fit(w.website, 120), hashtags: "" } } }; };
/** An exact detail is kept whole or left out. Half a price is worse than none. */
const fit = (s: string | undefined, max: number) => { const t = (s ?? "").trim(); return t.length <= max ? t : ""; };
/** India time, like every date in the product. Null when that moment has passed. */
export function moment(d: string | null, time: string, now: Date): string | null {
  if (!d || !realDay(d) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const t = Date.parse(`${d}T${time}:00+05:30`); return t > now.getTime() && t < now.getTime() + 365 * DAY ? new Date(t).toISOString() : null;
}
export const indiaToday = (now: Date) => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ without AI
   Reads short English requests such as "Make a Diwali poster and a post for Friday". Anything it doesn't recognise is left out, never guessed. */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const month = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const numbers: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const lead = "(?:\\b(on|for|by|this|before)\\s+)?(?:(?:this|next|coming)\\s+)?";
const DATES: [RegExp, (m: RegExpMatchArray, today: string) => string][] = [
  [new RegExp(`${lead}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}\\b(?:\\s+(20\\d\\d)\\b)?`, "i"), (m, t) => onDay(m[2]!, m[3]!, m[4], t)],
  [new RegExp(`${lead}\\b${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d\\d)\\b)?`, "i"), (m, t) => onDay(m[3]!, m[2]!, m[4], t)],
  [new RegExp(`${lead}\\bday after tomorrow\\b`, "i"), (_, t) => add(t, 2)], [new RegExp(`${lead}\\btomorrow\\b`, "i"), (_, t) => add(t, 1)], [new RegExp(`${lead}\\btoday\\b`, "i"), (_, t) => t],
  [new RegExp(`${lead}\\b(${WEEK.join("|")})\\b`, "i"), (m, t) => add(t, (WEEK.indexOf(m[2]!.toLowerCase()) - new Date(`${t}T00:00:00Z`).getUTCDay() + 6) % 7 + 1)],
];
const add = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
function onDay(d: string, m: string, y: string | undefined, today: string): string {
  const at = (year: number) => `${year}-${String(MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1).padStart(2, "0")}-${d.padStart(2, "0")}`;
  const year = Number(today.slice(0, 4)); return y ? at(Number(y)) : at(year) < today ? at(year + 1) : at(year);
}
/** The first date in the text, the words that said it, and the text without them. */
export function findDay(text: string, today: string): { day: string; said: string; by: string; rest: string } | null {
  for (const [r, f] of DATES) { const m = text.match(r); if (!m) continue; const d = f(m, today); if (realDay(d)) return { day: d, said: m[0].replace(/^(on|for|by|before)\s+/i, ""), by: (m[1] ?? "").toLowerCase(), rest: text.replace(m[0], " ") }; }
  return null;
}
const TIME = /(?:\bat\s+)?\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*(am|pm)\b/i;
const KIND: [StepKind, RegExp][] = [
  ["poster", /\b(posters?|flyers?|banners?|pamphlets?|instagram stor(?:y|ies))\b/i], ["post", /\b(?:(?:social media|instagram|facebook|linkedin)\s+)*(posts?|captions?)\b/i],
  ["task", /\b(tasks?|to-?dos?|reminders?|remind (?:me|us))\b/i], ["site_check", /\b(?:check|audit|review|test)\b.*\b(?:website|site|seo)\b|\b(?:website|site|seo) (?:check|audit)\b/i],
  ["calendar", /\b(calendar|meeting|deadline|campaign|event)\b/i],
];
const OTHER: [Elsewhere, RegExp][] = [
  ["ads", /\b(ads?|advert\w*|boost)\b/i], ["video", /\b(videos?|reels?)\b/i], ["whatsapp", /\bwhatsapp\b/i], ["voice", /\b(voice|(?:call|phone|ring) (?:the |my |our |all )?(?:customers?|leads?|them))\b/i], ["email", /\b(e-?mails?|newsletters?)\b/i],
  ["landing_page", /\b(landing|web) ?pages?\b/i], ["leads", /\b(leads?|enquir(?:y|ies)|follow(?:ing)?[- ]?ups?)\b/i], ["report", /\b(reports?|analytics|performance)\b/i],
];
export const FESTIVAL = /\b(diwali|deepavali|pongal|holi|eid|ramzan|ramadan|onam|navratri|navaratri|dussehra|durga puja|christmas|new year|ugadi|rakhi|raksha bandhan|ganesh\w*|janmashtami|baisakhi|bihu|independence day|republic day)\b/i;
const OFFER = /\s*\b(?:offering|with|at|get|for)?\s*(?:a\s+)?((?:(?:flat|up to)\s+)?\d{1,2}\s?%\s?(?:off|discount))/i;
const goal = (t: string, offer: string): Objective => offer || /\b(sale|offer|discount)\b/i.test(t) ? "offer" : FESTIVAL.test(t) ? "festival" : /\b(hiring|vacanc\w*|recruit\w*|job)\b/i.test(t) ? "hiring" : /\b(event|workshop|class|webinar|exhibition)\b/i.test(t) ? "event" : /\b(new|launch\w*|product|arrivals?)\b/i.test(t) ? "product" : "awareness";
const size = (t: string) => (/\bstor(?:y|ies)\b|\bstatus\b/i.test(t) ? "instagram_story" : /\ba3\b/i.test(t) ? "a3" : /\ba4\b|\bprint/i.test(t) ? "a4" : /\byoutube\b/i.test(t) ? "youtube_thumbnail" : /\bfacebook\b/i.test(t) ? "facebook_post" : /\blinkedin\b/i.test(t) ? "linkedin_post" : "instagram_square");
const channelsIn = (t: string) => CHANNEL_KEYS.filter((c) => new RegExp(`\\b${c}\\b`, "i").test(t));
const tidy = (s: string) => {
  let t = s.replace(/\s+/g, " ").trim(), before;
  const start = /^(?:please|kindly|also|then|and|can you|could you|i need|we need|i want|we want|i'd like|help me(?: to)?|make|create|design|write|prepare|draft|plan|schedule|add|give|get|do|publish|put|set|send|me|us|a|an|the|our|my|some|one|new (?=for|about)|in|to|about|for|on|of|saying|announcing|that|by|at|with)\b[\s,:-]*/i;
  do { before = t; t = t.replace(start, "").trim(); } while (t !== before);
  t = t.replace(/[\s,:-]*\b(?:for|on|by|at|in|to|about|with|of|and|our|the|a)$/i, "").replace(/^[\s,:-]+|[\s,:-]+$/g, ""); return t && t[0]!.toUpperCase() + t.slice(1);
};
/** Splits a request into parts that each ask for one thing. A part that asks for nothing belongs to its neighbour: "tea and coffee" stays together. */
function parts(request: string): { text: string; kind: StepKind | null; other: Elsewhere | null }[] {
  const bits = request.split(/((?:[.!?;]+(?=\s|$))|\n+|,|\s+(?:and then|and|then|plus|&)\s+)/i); const out: ReturnType<typeof parts> = []; let waiting = "";
  for (let i = 0; i < bits.length; i += 2) {
    const text = bits[i]!, joined = i ? bits[i - 1]! : ""; if (!text.trim()) continue;
    const kind = KIND.find(([, r]) => r.test(text))?.[0] ?? null, other = kind ? null : OTHER.find(([, r]) => r.test(text))?.[0] ?? null; const last = out.at(-1);
    if (kind || other) { out.push({ text: waiting + text, kind, other }); waiting = ""; }
    else if (last) last.text += joined.replace(/\n+/, " ") + text; else waiting += text + (bits[i + 1] ?? " ");
  }
  return out;
}
export function planByRules(request: string, now: Date): Plan {
  const today = indiaToday(now), steps: PlanStep[] = [], elsewhere = new Set<Elsewhere>(); let topic = "";
  for (const p of parts(request)) {
    if (p.other) { elsewhere.add(p.other); continue; } const kind = p.kind!; let t = p.text;
    if (kind === "site_check") { if (!steps.some((s) => s.kind === kind)) steps.push({ kind, title: "Check the website", details: {} }); continue; }
    const word = KIND.find(([k]) => k === kind)![1];
    const n = t.match(new RegExp(`\\b(\\d{1,2}|${Object.keys(numbers).join("|")})\\b(?!\\s*%)(?!\\s*(?:st|nd|rd|th)?\\s+${month}\\b)(?=\\s+(?:[\\w-]+\\s+){0,3}?${word.source.replace(/^\\b/, "")})`, "i"));
    const count = Math.min(Math.max(n ? numbers[n[1]!.toLowerCase()] ?? Number(n[1]) : 1, 1), MAX_STEPS); if (n) t = t.replace(n[1]!, " ");
    const date = findDay(t, today); if (date) t = date.rest; const clock = t.match(TIME); if (clock) t = t.replace(clock[0], " ");
    const time = clock ? `${String((Number(clock[1]) % 12) + (clock[3]!.toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${clock[2] ?? "00"}` : "10:00";
    if (kind === "task") { const title = tidy(t.replace(word, " ")); steps.push({ kind, title: clip(title, 160) || "Task", details: { details: "", priority: /\burgent\b/i.test(t) ? "high" : "normal", due: date?.day ?? null } }); continue; }
    if (kind === "calendar") {
      const what = CALENDAR_KINDS.find((k) => new RegExp(`\\b${k}\\b`, "i").test(t)) ?? "event"; const title = tidy(t.replace(/\b(?:to|on|in) (?:the |our |my )?calendar\b|\bcalendar\b/gi, " "));
      steps.push({ kind, title: clip(title, 160) || "Calendar entry", details: { kind: what, notes: "", from: date?.day ?? today, to: date?.day ?? today } }); continue;
    }
    const lang = t.match(new RegExp(`\\bin (${Object.values(LANGUAGES).join("|")})\\b`, "i")); if (lang) t = t.replace(lang[0], " ");
    const language = (lang && (Object.keys(LANGUAGES) as Language[]).find((k) => LANGUAGES[k].toLowerCase() === lang[1]!.toLowerCase())) || "en";
    const off = t.match(OFFER), offer = off ? off[1]!.trim() : ""; if (off) t = t.replace(off[0], " "); const channels = channelsIn(t), shape = size(t);
    t = t.replace(word, " ").replace(/\b(?:on|for|to)?\s*(?:(?:instagram|facebook|linkedin|social media|whatsapp|youtube)\b[\s,&]*(?:and\s+)?)+(?:stor(?:y|ies)|status)?/gi, " ").replace(/\ba[34]\b|\b(?:instagram\s+)?stor(?:y|ies)\b/gi, " ");
    const own = tidy(t); if (own.length >= 3) topic = own; const about = own.length >= 3 ? own : topic; const message = about.length >= 5 ? about : "";
    for (let i = 0; i < count; i++) {
      const w: Words = { title: `${about || STEP_KINDS[kind]}${count > 1 ? ` ${i + 1}` : ""}`, message, objective: goal(about, offer), language, offer };
      // "for Friday" says when to do it. "on Friday" on a poster is something to print.
      steps.push(kind === "poster" ? posterStep({ ...w, when: date?.by === "on" ? date.said : "" }, shape) : postStep(w, channels, moment(date?.day ?? null, time, now)));
    }
  }
  return { steps: steps.slice(0, MAX_STEPS), elsewhere: [...elsewhere] };
}
