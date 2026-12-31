import { z } from "zod";
import { clip } from "./copy.ts";
import { LANGUAGES, type Language } from "./model.ts";

/** Short videos made of scenes. No server imports: the editor in the browser uses this file too. Every word is drawn by the poster engine, so nothing on screen is invented or misspelt by a model. */
export const VIDEO_SHAPES = {
  tall: { name: "Tall, for Reels, Shorts and status", width: 1080, height: 1920 }, portrait: { name: "Portrait, for the Instagram feed", width: 1080, height: 1350 },
  square: { name: "Square, for feeds", width: 1080, height: 1080 }, wide: { name: "Wide, for YouTube and websites", width: 1920, height: 1080 },
} as const;
export type VideoShape = keyof typeof VIDEO_SHAPES;
export const isVideoShape = (v: unknown): v is VideoShape => typeof v === "string" && Object.hasOwn(VIDEO_SHAPES, v);
export const VIDEO_KINDS = { offer: "Offer or sale", product: "Product or service", property: "Property", lesson: "Tip or lesson", festival: "Festival greeting", announcement: "Announcement" } as const;
export type VideoKind = keyof typeof VIDEO_KINDS;
export const LOOKS = { lower: "At the bottom", center: "In the middle", top: "At the top" } as const;
export const MOVES = { in: "Slowly closer", out: "Slowly away", still: "Still" } as const;
export const JOINS = { fade: "Fade", slide: "Slide", cut: "Straight cut" } as const;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const line = (max: number) => z.string().trim().max(max).default("");

export const VIDEO_LIMITS = { scenes: 12, seconds: 60, sceneMin: 2, sceneMax: 15, heading: 80, text: 160, say: 160 } as const;
/** How long one scene takes to give way to the next, and how long the closing card stays. */
export const JOIN_SECONDS = 0.5, END_SECONDS = 4;

export const videoBriefSchema = z.object({
  about: z.string().trim().min(5, "Say what the video is about, in at least a few words.").max(1000, "Keep the description under 1,000 characters."),
  kind: z.enum(keys(VIDEO_KINDS)), language: z.enum(Object.keys(LANGUAGES) as [Language, ...Language[]]), offer: line(80), audience: line(200),
  photos: z.array(z.uuid()).max(VIDEO_LIMITS.scenes).default([]), cta: line(40), phone: line(40), website: line(80), place: line(120),
});
export type VideoBrief = z.infer<typeof videoBriefSchema>;
export const sceneSchema = z.object({
  id: z.string().regex(/^[\w-]{1,40}$/), media: z.uuid().nullable(), start: z.number().min(0).max(3600), sound: z.boolean(), seconds: z.number().min(VIDEO_LIMITS.sceneMin).max(VIDEO_LIMITS.sceneMax),
  heading: z.string().max(VIDEO_LIMITS.heading), text: z.string().max(VIDEO_LIMITS.text), say: z.string().max(VIDEO_LIMITS.say), look: z.enum(keys(LOOKS)), move: z.enum(keys(MOVES)),
});
export type Scene = z.infer<typeof sceneSchema>;
const endSchema = z.object({ cta: z.string().max(40), phone: z.string().max(40), website: z.string().max(80), place: z.string().max(120) });
export const videoSchema = z.object({
  v: z.literal(1), scenes: z.array(sceneSchema).min(1).max(VIDEO_LIMITS.scenes), end: endSchema.nullable(), logo: z.boolean(), join: z.enum(keys(JOINS)), subtitles: z.boolean(),
  music: z.uuid().nullable(), level: z.number().int().min(0).max(100), voice: z.uuid().nullable(),
});
export type Video = z.infer<typeof videoSchema>;
export const videoSeconds = (v: Video) => Math.round((v.scenes.reduce((n, s) => n + s.seconds, 0) + (v.end ? END_SECONDS : 0)) * 10) / 10;

// ---------------------------------------------------------------- words
/** Long enough to read twice. */
export const readingTime = (...words: string[]) => Math.min(8, Math.max(3, Math.round((2 + words.join(" ").length / 16) * 2) / 2));
export type ScriptLine = { heading: string; text: string; say: string };
/** Turns a script into a video. The offer gets a scene of its own, exactly as typed, and the pictures are used in the order they were chosen. */
export function assembleVideo(b: VideoBrief, script: ScriptLine[]): Video {
  const lines = script.slice(0, b.offer ? 7 : 8); if (b.offer) lines.push({ heading: b.offer, text: "", say: "" });
  const scenes: Scene[] = []; let left = VIDEO_LIMITS.seconds - END_SECONDS;
  for (const [i, s] of lines.entries()) {
    const seconds = Math.min(readingTime(s.heading, s.text, s.say), left); if (seconds < VIDEO_LIMITS.sceneMin) break; left -= seconds;
    scenes.push({ id: `s${i + 1}`, media: b.photos.length ? b.photos[i % b.photos.length]! : null, start: 0, sound: false, seconds, heading: s.heading, text: s.text, say: s.say, look: s.heading === b.offer && b.offer ? "center" : "lower", move: i % 2 ? "out" : "in" });
  }
  const end = { cta: b.cta, phone: b.phone, website: b.website, place: b.place };
  return { v: 1, scenes, end, logo: true, join: "fade", subtitles: false, music: null, level: 60, voice: null };
}
/** No model: the customer's own sentences, one to a scene. */
export function ownScript(b: VideoBrief): ScriptLine[] {
  const said = b.about.replace(/[ \t]+/g, " ").split(/(?<=[.!?।])\s+|\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
  return said.map((s) => { const bare = s.replace(/[.।]+$/, ""); return bare.length <= 60 ? { heading: bare, text: "", say: "" } : { heading: "", text: clip(s, VIDEO_LIMITS.text), say: "" }; });
}

// ---------------------------------------------------------------- before and after making
/** Subtitles as a file, for sites that take them separately. Lines stay up for their whole scene. */
export function subtitleFile(v: Video): string {
  const at = (s: number) => { const ms = Math.round(s * 1000), p = (n: number, w = 2) => String(n).padStart(w, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  let t = 0; const out: string[] = []; for (const s of v.scenes) { const from = t; t += s.seconds; if (s.say) out.push(`${out.length + 1}\n${at(from)} --> ${at(t)}\n${s.say}\n`); } return out.join("\n");
}
/** What still has to be done before the video can be made. */
export function videoProblems(v: Video): string[] {
  const out: string[] = []; v.scenes.forEach((s, i) => { if (!s.media && !s.heading.trim() && !s.text.trim()) out.push(`Scene ${i + 1} is empty. Add words or a picture.`); });
  if (videoSeconds(v) > VIDEO_LIMITS.seconds) out.push(`Shorten the video to ${VIDEO_LIMITS.seconds} seconds. It’s ${videoSeconds(v)} now.`); return out;
}
