/** The poster document and brief. No server imports: the editor in the browser uses this file too. */
import { z } from "zod";

export type Aspect = "tall" | "portrait" | "square" | "wide";
/** safe = the fraction of each edge that platform interface or print trimming can cover: top, right, bottom, left. */
export type Format = { key: string; name: string; group: string; width: number; height: number; safe: [number, number, number, number]; print?: true; /** Dots per inch, when it isn’t the usual 300 for print. */ dpi?: number };
const screen: Format["safe"] = [0.065, 0.065, 0.065, 0.065];
export const FORMATS: readonly Format[] = [
  { key: "instagram_square", name: "Instagram square", group: "Instagram and WhatsApp", width: 1080, height: 1080, safe: screen },
  { key: "instagram_portrait", name: "Instagram portrait", group: "Instagram and WhatsApp", width: 1080, height: 1350, safe: [0.055, 0.065, 0.055, 0.065] },
  { key: "instagram_story", name: "Story or WhatsApp status", group: "Instagram and WhatsApp", width: 1080, height: 1920, safe: [0.135, 0.075, 0.175, 0.075] },
  { key: "facebook_post", name: "Facebook post", group: "Facebook and LinkedIn", width: 1200, height: 630, safe: [0.085, 0.05, 0.085, 0.05] },
  { key: "linkedin_post", name: "LinkedIn post", group: "Facebook and LinkedIn", width: 1200, height: 627, safe: [0.085, 0.05, 0.085, 0.05] },
  { key: "youtube_thumbnail", name: "YouTube thumbnail", group: "Video and web", width: 1280, height: 720, safe: [0.08, 0.05, 0.12, 0.05] },
  { key: "display_landscape", name: "Google display ad, landscape", group: "Video and web", width: 1200, height: 628, safe: [0.085, 0.05, 0.085, 0.05] },
  { key: "a4", name: "A4 poster", group: "Print", width: 2480, height: 3508, safe: [0.05, 0.065, 0.05, 0.065], print: true },
  { key: "a3", name: "A3 poster", group: "Print", width: 3508, height: 4961, safe: [0.05, 0.065, 0.05, 0.065], print: true },
];
/** Sizes people type in. Screens in pixels, print in millimetres. Larger prints get fewer dots, because they are seen from further away. */
export const CUSTOM = { px: { min: 300, max: 4000 }, mm: { min: 50, max: 3000 }, ratio: 3 } as const;
const PRINT_EDGE = 4961; // the long side of A3, the largest file we make
export function customKey(width: number, height: number, unit: "px" | "mm"): string | null {
  const { min, max } = CUSTOM[unit]; if (![width, height].every((v) => Number.isInteger(v) && v >= min && v <= max)) return null;
  return Math.max(width, height) / Math.min(width, height) > CUSTOM.ratio ? null : `${unit === "px" ? "custom" : "print"}_${width}x${height}`;
}
function custom(key: string): Format | undefined {
  const m = key.match(/^(custom|print)_(\d{2,4})x(\d{2,4})$/); if (!m) return undefined;
  const [w, h] = [Number(m[2]), Number(m[3])] as [number, number], unit = m[1] === "custom" ? "px" : "mm"; if (customKey(w, h, unit) !== key) return undefined;
  if (unit === "px") return { key, name: `${w} × ${h} pixels`, group: "Your own size", width: w, height: h, safe: screen };
  const dpi = Math.min(300, Math.floor((PRINT_EDGE * 25.4) / Math.max(w, h))), at = (mm: number) => Math.round((mm / 25.4) * dpi);
  return { key, name: `${w} × ${h} mm`, group: "Your own size", width: at(w), height: at(h), safe: [0.055, 0.055, 0.055, 0.055], print: true, dpi };
}
export const format = (key: string): Format | undefined => FORMATS.find((f) => f.key === key) ?? custom(key);
export const aspectOf = (w: number, h: number): Aspect => (h / w > 1.55 ? "tall" : h / w > 1.12 ? "portrait" : h / w > 0.85 ? "square" : "wide");

export const OBJECTIVES = { offer: "Offer or sale", product: "Product or service", event: "Event", festival: "Festival greeting", hiring: "Hiring", announcement: "Announcement", awareness: "Brand awareness" } as const;
export const STYLES = { bold: "Bold", clean: "Clean", elegant: "Elegant" } as const;
export const LANGUAGES = { en: "English", hi: "Hindi", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", bn: "Bengali", gu: "Gujarati", mr: "Marathi" } as const;
export type Objective = keyof typeof OBJECTIVES; export type Style = keyof typeof STYLES; export type Language = keyof typeof LANGUAGES;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

const line = (max: number) => z.string().trim().max(max).default("");
/** Everything under "exact" is printed as typed. Models may read it but never rewrite it. */
export const briefSchema = z.object({
  message: z.string().trim().min(5, "Say what the poster is about, in at least a few words.").max(600, "Keep the description under 600 characters."),
  objective: z.enum(keys(OBJECTIVES)), style: z.enum(keys(STYLES)), language: z.enum(keys(LANGUAGES)),
  audience: line(200),
  headline: line(90), points: z.array(z.string().trim().min(1).max(70, "Keep each point under 70 characters.")).max(4, "Add up to four points.").default([]),
  offer: line(40), when: line(80), where: line(120), phone: line(40), website: line(80), cta: line(30), terms: line(160),
  photoId: z.uuid().nullable().default(null), showLogo: z.boolean().default(true),
});
export type Brief = z.infer<typeof briefSchema>;

export const PALETTE = ["primary", "accent", "ink", "paper", "onPrimary", "onAccent"] as const;
export type Token = (typeof PALETTE)[number];
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const color = z.union([z.enum(PALETTE), hex]);
export type Color = z.infer<typeof color>;
const n = z.number().finite();
const base = { id: z.string().regex(/^[\w-]{1,40}$/), name: z.string().max(60), x: n.min(-20000).max(20000), y: n.min(-20000).max(20000), w: n.min(1).max(20000), h: n.min(1).max(20000), opacity: n.min(0).max(1).optional(), /** Layers sharing a group move together, such as a button and its label. */ group: z.string().max(40).optional(), hidden: z.boolean().optional() };
const textLayer = z.object({
  ...base, type: z.literal("text"), role: z.string().max(30), text: z.string().max(600), font: z.enum(["sans", "serif", "display"]), weight: z.union([z.literal(400), z.literal(500), z.literal(700), z.literal(800)]),
  size: n.min(4).max(2000), color, align: z.enum(["left", "center", "right"]), valign: z.enum(["top", "middle", "bottom"]), lineHeight: n.min(0.8).max(2.5), caps: z.boolean().optional(),
});
const shapeLayer = z.object({
  ...base, type: z.literal("shape"), shape: z.enum(["rect", "ellipse", "polygon"]), fill: color, radius: n.min(0).max(4000).optional(),
  outline: n.min(0).max(400).optional(),                                  // stroke width; the shape is then hollow
  fade: z.enum(["up", "down", "left", "right"]).optional(),               // fades from transparent to solid in that direction
  points: z.array(z.tuple([n.min(-1).max(2), n.min(-1).max(2)])).max(16).optional(),
});
const imageLayer = z.object({ ...base, type: z.literal("image"), assetId: z.uuid(), fit: z.enum(["cover", "contain"]), radius: n.min(0).max(4000).optional(), anchor: z.enum(["center", "top", "bottom", "left", "right"]).optional() });
export const layerSchema = z.discriminatedUnion("type", [textLayer, shapeLayer, imageLayer]);
export const documentSchema = z.object({
  v: z.literal(1), template: z.string().max(40), width: n.int().min(100).max(8000), height: n.int().min(100).max(8000), dpi: n.int().min(20).max(300).optional(),
  palette: z.record(z.enum(PALETTE), hex), background: color, layers: z.array(layerSchema).min(1).max(60),
});
export type TextLayer = z.infer<typeof textLayer>; export type ShapeLayer = z.infer<typeof shapeLayer>; export type ImageLayer = z.infer<typeof imageLayer>;
export type Layer = z.infer<typeof layerSchema>; export type PosterDocument = z.infer<typeof documentSchema>;

// ---------------------------------------------------------------- colour
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
export const mix = (a: string, b: string, t: number) => { const [x, y] = [rgb(a), rgb(b)]; return toHex(x.map((v, i) => v + (y[i]! - v) * t)); };
export const luminance = (h: string) => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const resolve = (c: Color, p: PosterDocument["palette"]) => (c.startsWith("#") ? c : p[c as Token]);

/** Turns two brand colours into a full palette whose text colours are always readable. */
export function buildPalette(primary: string | null, secondary: string | null): PosterDocument["palette"] {
  const p = primary ?? "#0f3d56";
  const dark = mix(p, "#0b0b10", 0.82), light = mix(p, "#ffffff", 0.94);
  let a = secondary ?? mix(p, "#ffb020", 0.85);
  // Two near-identical brand colours would make the accent invisible against the background.
  if (contrast(a, p) < 1.35) a = luminance(p) > 0.35 ? mix(a, "#000000", 0.6) : mix(a, "#ffffff", 0.72);
  const on = (bg: string) => (contrast(bg, "#ffffff") >= 3.6 || contrast(bg, "#ffffff") >= contrast(bg, dark) ? "#ffffff" : dark);
  return { primary: p, accent: a, ink: dark, paper: light, onPrimary: on(p), onAccent: on(a) };
}
