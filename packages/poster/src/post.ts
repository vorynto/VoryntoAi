import { z } from "zod";
import { LANGUAGES, OBJECTIVES, type Language, type Objective } from "./model.ts";

/** What a customer tells us about a social post. As with posters, the exact details are printed as typed and never rewritten. */
const line = (max: number) => z.string().trim().max(max).default("");
export const postBriefSchema = z.object({
  message: z.string().trim().min(5, "Say what the post is about, in at least a few words.").max(1000, "Keep the description under 1,000 characters."),
  objective: z.enum(Object.keys(OBJECTIVES) as [Objective, ...Objective[]]), language: z.enum(Object.keys(LANGUAGES) as [Language, ...Language[]]),
  audience: line(200), offer: line(80), when: line(80), where: line(120), phone: line(40), website: line(120), hashtags: line(200),
});
export type PostBrief = z.infer<typeof postBriefSchema>;

/**
 * How we write for each channel. What a channel accepts lives in public.social_channels.
 * `comfortable` is the length we aim for; X cuts posts at 280 unless the account pays.
 */
export const WRITING: Record<string, { comfortable: number; tags: number; guide: string }> = {
  instagram: { comfortable: 900, tags: 8, guide: "two or three short paragraphs. The first line has to make someone stop scrolling" },
  facebook: { comfortable: 600, tags: 3, guide: "one or two short paragraphs, conversational" },
  linkedin: { comfortable: 1000, tags: 4, guide: "two or three short paragraphs, professional, about why it matters to the reader" },
  x: { comfortable: 280, tags: 2, guide: "one or two sentences, at most 180 characters" },
  whatsapp: { comfortable: 300, tags: 0, guide: "one or two sentences, like a message to a regular customer" },
};

/** Accepts "#Sale, new arrivals" in any script and returns clean, unique tags. */
export function hashtags(s: string): string[] {
  const seen = new Set<string>();
  return s.split(/[\s,#]+/).filter((t) => { const k = t.toLowerCase(); if (!/^[\p{L}\p{M}\p{N}_]{2,40}$/u.test(t) || !/\p{L}/u.test(t) || seen.has(k)) return false; seen.add(k); return true; }).map((t) => `#${t}`);
}
/** Shortens at the end of a sentence when there is one in the second half, otherwise at a word. Line breaks are kept. */
export function shorten(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, Math.max(0, max)); const stop = Math.max(...[...cut.matchAll(/[.!?।](?=\s|$)/g)].map((m) => m.index + 1), 0);
  if (stop > max / 2) return cut.slice(0, stop);
  return cut.slice(0, Math.max(cut.search(/\s\S*$/), Math.floor(max * 0.6))).replace(/[\s,;:–-]+$/, "");
}
/** The exact details, one to a line, leaving out any the text already contains. */
const details = (b: PostBrief, text: string) => [b.offer, b.when, b.where, b.phone, b.website].filter((x) => x && !text.includes(x)).join("\n");

/** Puts a caption together: the words, the exact details, then hashtags if they fit. Pass `cut` for words a model wrote; a customer's own words are never cut. */
export function assemble(channel: string, b: PostBrief, words: string, tags: string[], cut = false): string {
  const w = WRITING[channel] ?? { comfortable: 600, tags: 0 }; const facts = details(b, words); const room = w.comfortable - (facts ? facts.length + 2 : 0);
  const body = cut ? (room > 20 ? shorten(words, room) : "") : words; let out = [body, facts].filter(Boolean).join("\n\n");
  const fit: string[] = []; for (const t of tags.slice(0, w.tags)) if (out.length + 2 + [...fit, t].join(" ").length <= w.comfortable) fit.push(t);
  if (fit.length) out += `\n\n${fit.join(" ")}`;
  return out;
}
/** A starting point with no AI: the customer's own words on every channel. */
export const ownWords = (channel: string, b: PostBrief) => assemble(channel, b, b.message, hashtags(b.hashtags));
