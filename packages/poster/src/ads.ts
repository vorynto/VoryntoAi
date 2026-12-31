import { z } from "zod";
import { clip } from "./copy.ts";
import { LANGUAGES, type Language } from "./model.ts";
import { shorten } from "./post.ts";

/** Advertising plans: what a customer tells us, and the words that go in the advertisement. */
export const AD_PLATFORMS = { meta_ads: "Meta", google_ads: "Google" } as const;
export type AdPlatform = keyof typeof AD_PLATFORMS;
export const isAdPlatform = (v: unknown): v is AdPlatform => typeof v === "string" && v in AD_PLATFORMS;
export const AD_GOALS = { leads: "Get enquiries", sales: "Get sales", traffic: "Bring people to a page", engagement: "Get likes, comments and messages", awareness: "Be seen by many people" } as const;
export type AdGoal = keyof typeof AD_GOALS;
export const goalsFor = (p: AdPlatform): AdGoal[] => (p === "google_ads" ? ["leads", "sales", "traffic"] : ["leads", "sales", "traffic", "engagement", "awareness"]);

const line = (max: number) => z.string().trim().max(max).default("");
export const adBriefSchema = z.object({
  about: z.string().trim().min(5, "Say what you’re advertising, in at least a few words.").max(1000, "Keep the description under 1,000 characters."),
  offer: line(80), audience: line(200), language: z.enum(Object.keys(LANGUAGES) as [Language, ...Language[]]),
});
export type AdBrief = z.infer<typeof adBriefSchema>;
/** `texts` are descriptions on Google and primary texts on Meta. Keywords use Google's own notation: "phrase", [exact], or bare for broad. */
export const adContentSchema = z.object({ headlines: z.array(z.string()), texts: z.array(z.string()), keywords: z.array(z.string()), negatives: z.array(z.string()) });
export type AdContent = z.infer<typeof adContentSchema>;

/**
 * Google's are hard limits (support.google.com/google-ads/answer/7684791). Meta's are the lengths its ads guide recommends,
 * past which text is usually cut on screen, so those only warn. The database holds the hard limits too.
 */
export const AD_LIMITS = {
  google_ads: { headline: 30, text: 90, headlines: 15, texts: 4, needs: { headlines: 3, texts: 2, keywords: 1 }, hard: true },
  meta_ads: { headline: 27, text: 150, headlines: 5, texts: 5, needs: { headlines: 1, texts: 1, keywords: 0 }, hard: false },
} as const;

export const unique = (list: string[]) => { const seen = new Set<string>(); return list.map((x) => x.trim().replace(/\s+/g, " ")).filter((x) => { const k = x.toLowerCase(); if (!x || seen.has(k)) return false; seen.add(k); return true; }); };
/** One per line, as typed, without blanks or repeats. */
export const lines = (s: string) => unique(s.split(/\r?\n/));
/** A keyword Google accepts, or nothing. */
export function cleanKeyword(s: string): string { const t = s.toLowerCase().replace(/[[\]"!@%*,;<>{}|\\^=~`()?.]/g, " ").replace(/\s+/g, " ").trim(); return t && t.length <= 80 && t.split(" ").length <= 10 ? t : ""; }
export function readKeyword(k: string): { text: string; match: "Broad" | "Phrase" | "Exact" } {
  const m = k.trim().match(/^(?:\[(.*)\]|"(.*)")$/); return m ? { text: (m[1] ?? m[2])!.trim(), match: m[1] !== undefined ? "Exact" : "Phrase" } : { text: k.trim(), match: "Broad" };
}

/** What still has to be done before a plan can go for approval, in the order the form shows it. */
export function adProblems(platform: AdPlatform, c: AdContent, url: string): string[] {
  const l = AD_LIMITS[platform], out: string[] = []; const few = (n: number, need: number, one: string, many: string) => { if (n < need) out.push(`Add ${need - n === 1 ? `one more ${one}` : `${need - n} more ${many}`}.`); };
  few(c.headlines.length, l.needs.headlines, "headline", "headlines"); few(c.texts.length, l.needs.texts, platform === "google_ads" ? "description" : "text", platform === "google_ads" ? "descriptions" : "texts"); few(c.keywords.length, l.needs.keywords, "keyword", "keywords");
  if (l.hard) { for (const h of c.headlines) if (h.length > l.headline) out.push(`Shorten “${h}” to ${l.headline} characters.`); for (const t of c.texts) if (t.length > l.text) out.push(`Shorten “${clip(t, 40)}…” to ${l.text} characters.`); }
  if (!url) out.push("Add the page the ad opens."); return out;
}

/** The offer is printed exactly as typed, in a line of its own. */
const withOffer = (platform: AdPlatform, b: AdBrief, c: AdContent): AdContent => {
  const l = AD_LIMITS[platform]; if (!b.offer) return c; const has = (x: string[]) => x.some((t) => t.includes(b.offer));
  if (platform === "meta_ads") return { ...c, texts: c.texts.map((t) => (t.includes(b.offer) ? t : `${t}\n\n${b.offer}`)) };
  if (has(c.headlines) || has(c.texts)) return c;
  return b.offer.length <= l.headline ? { ...c, headlines: unique([b.offer, ...c.headlines]).slice(0, l.headlines) } : { ...c, texts: unique([b.offer, ...c.texts]).slice(0, l.texts) };
};
/** Puts together words that have already been checked. */
export const assembleAd = (platform: AdPlatform, b: AdBrief, c: AdContent): AdContent => {
  const l = AD_LIMITS[platform]; const google = platform === "google_ads"; const keep = (x: string[]) => unique(x.map(cleanKeyword)); const negatives = google ? keep(c.negatives).slice(0, 30) : [];
  return withOffer(platform, b, { headlines: unique(c.headlines).slice(0, google ? 12 : l.headlines), texts: (google ? unique(c.texts) : c.texts.map((t) => t.trim()).filter(Boolean)).slice(0, l.texts), keywords: google ? keep(c.keywords).filter((k) => !negatives.includes(k)).slice(0, 30).map((k) => `"${k}"`) : [], negatives });
};
/** A starting point with no AI: only the customer's own words, however few that makes. */
export function ownAdWords(platform: AdPlatform, b: AdBrief, brand: string): AdContent {
  const l = AD_LIMITS[platform]; const said = b.about.split(/(?<=[.!?।])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  if (platform === "meta_ads") return withOffer(platform, b, { headlines: unique([clip(said[0] ?? b.about, 40)]), texts: [b.about], keywords: [], negatives: [] });
  return withOffer(platform, b, { headlines: unique([brand, ...said.map((s) => s.replace(/[.!?।]+$/, ""))].filter((s) => s.length <= l.headline)).slice(0, l.headlines), texts: unique(said.map((s) => shorten(s, l.text))).slice(0, l.texts), keywords: [], negatives: [] });
}
