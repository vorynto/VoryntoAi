import { z } from "zod";
import { STYLES, type Brief, type Objective, type Style } from "./model.ts";

/** The only words a model may write. Prices, dates, places and contact details always come from the brief. */
export type Copy = { eyebrow: string; headline: string; subhead: string; points: string[]; cta: string; style?: Style };
export const LIMITS = { eyebrow: 32, headline: 70, subhead: 150, point: 60, cta: 24 } as const;
const concept = z.object({ eyebrow: z.string(), headline: z.string(), subhead: z.string(), points: z.array(z.string()), cta: z.string(), style: z.enum(Object.keys(STYLES) as [Style, ...Style[]]) });
/** Three named concepts rather than a list, because small models return empty lists. Lengths are checked after the reply: several providers reject limits inside a schema. */
export const conceptsSchema = z.object({ first: concept, second: concept, third: concept });

const label: Record<Objective, string> = { offer: "Special offer", product: "Now available", event: "You’re invited", festival: "Season’s greetings", hiring: "We’re hiring", announcement: "Announcement", awareness: "" };
const action: Record<Objective, string> = { offer: "Shop now", product: "Enquire now", event: "Save your seat", festival: "", hiring: "Apply now", announcement: "Learn more", awareness: "Learn more" };

/** Cuts at a word boundary. */
export const clip = (s: string, max: number) => { const t = s.trim().replace(/\s+/g, " "); if (t.length <= max) return t; const c = t.slice(0, max + 1); return c.slice(0, Math.max(c.lastIndexOf(" "), Math.floor(max * 0.6))).replace(/[\s,;:.–-]+$/, ""); };

/** No model: arranges the customer's own words. Fixed phrases exist in English only, so other languages use nothing we wrote. */
export function writeFromBrief(b: Brief): Copy {
  const [first = "", ...rest] = b.message.replace(/\s+/g, " ").match(/[^.!?।]+[.!?।]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [b.message];
  const headline = b.headline || clip(first.replace(/[.।]$/, ""), LIMITS.headline); const cut = !b.headline && clip(first, 999).replace(/[.।]$/, "").length > headline.length;
  const en = b.language === "en";
  return { eyebrow: en ? label[b.objective] : "", headline, subhead: b.headline || cut ? clip(b.message, LIMITS.subhead) : clip(rest.join(" "), LIMITS.subhead), points: [], cta: en ? action[b.objective] : "" };
}

const digits = (s: string) => (s.normalize("NFKC").match(/\d[\d,.:/]*/g) ?? []).map((x) => x.replace(/[,.:/]+$/, "").replace(/,/g, ""));
const claims = /\b(guarante\w*|no\.?\s?1|number one|#1|world.?s? best|cheapest|lowest price|award.?winning|certified|free|100%)\b/gi;
/**
 * Rejects copy that states something the customer didn't: any number, or a strong claim, missing from the brief and brand details.
 * Returns the reason, or null when the copy can be used.
 */
export function problemWith(c: Copy, source: string): string | null {
  const text = [c.eyebrow, c.headline, c.subhead, ...c.points, c.cta].join(" \n "); const known = new Set(digits(source)); const src = source.toLowerCase();
  if (!c.headline.trim()) return "no headline";
  if (c.eyebrow.length > LIMITS.eyebrow || c.headline.length > LIMITS.headline || c.subhead.length > LIMITS.subhead || c.cta.length > LIMITS.cta || c.points.length > 4 || c.points.some((p) => p.length > LIMITS.point)) return "too long";
  const number = digits(text).find((d) => !known.has(d)); if (number) return `number not in the brief: ${number}`;
  const claim = (text.match(claims) ?? []).find((x) => !src.includes(x.toLowerCase())); if (claim) return `claim not in the brief: ${claim}`;
  if (/https?:|www\.|[<>{}[\]*_#]{2}|@\w/i.test(text)) return "contains markup or a link";
  return null;
}
