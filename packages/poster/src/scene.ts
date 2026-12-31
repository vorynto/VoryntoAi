import { buildPalette, type Color, type Layer, type PosterDocument, type TextLayer } from "./model.ts";
import { layoutText } from "./text.ts";
import { VIDEO_SHAPES, type Video, type VideoShape } from "./video.ts";

/** Lays out one scene of a video as a poster document. */
export type VideoBrand = { name: string; primary: string | null; secondary: string | null; logo: { id: string; width: number; height: number } | null };
/** What each layer is for: the picture can move, the shade stays, and the words arrive. */
export const part = (l: Layer): "back" | "still" | "words" => (l.id.startsWith("back") ? "back" : l.id.startsWith("still") ? "still" : "words");

/** Draws scene `n`, or the closing card when n is the number of scenes. With `clip`, a video plays behind, so no picture is drawn. */
export function sceneDocument(v: Video, n: number, shape: VideoShape, brand: VideoBrand, clip = false): PosterDocument {
  const { width: W, height: H } = VIDEO_SHAPES[shape], short = Math.min(W, H), u = short / 1080; const s = v.scenes[n], media = Boolean(s?.media), on: Color = media ? "#ffffff" : "onPrimary", dark = "#0b0b10";
  const layers: Layer[] = []; const logo = v.logo ? brand.logo : null; const side = W * 0.08, wide = W - 2 * side;
  // Apps cover the top and bottom of tall videos with their own buttons.
  let top = H * (shape === "tall" ? 0.11 : 0.06), bottom = H * (shape === "tall" ? 0.81 : 0.93); const gap = 26 * u;
  const words = (id: string, text: string, size: number, weight: TextLayer["weight"], max: number, o: Partial<TextLayer> = {}): TextLayer => {
    const l: TextLayer = { id, name: id.split("-")[1]!, type: "text", role: id.endsWith("heading") ? "headline" : "text", text, font: "sans", weight, size: size * u, color: on, align: "center", valign: "top", lineHeight: 1.3, x: side, y: 0, w: wide, h: max, ...o };
    const t = layoutText(l); return { ...l, size: t.size, h: Math.max(t.height, t.size) };
  };
  const rect = (id: string, name: string, fill: Color, x: number, y: number, w: number, h: number, o: object = {}): Layer => ({ id, name, type: "shape", shape: "rect", fill, x, y, w, h, ...o });
  const mark = (id: string, height: number, y: number, middle: boolean): number => {
    if (!logo) return 0; const h = height * u, pad = h * 0.18, w = Math.min(wide * (middle ? 0.8 : 0.36), (h * logo.width) / logo.height), hh = (w * logo.height) / logo.width, x = middle ? (W - w) / 2 - pad : side;
    layers.push(rect(`${id}-plate`, "Logo background", "#ffffff", x, y, w + 2 * pad, hh + 2 * pad, { radius: pad * 1.2 }), { id: `${id}-logo`, name: "Logo", type: "image", assetId: logo.id, fit: "contain", x: x + pad, y: y + pad, w, h: hh }); return hh + 2 * pad;
  };

  if (media) { if (!clip) layers.push({ id: "back-photo", name: "Picture", type: "image", assetId: s!.media!, fit: "cover", x: 0, y: 0, w: W, h: H }); }
  else layers.push(rect("back-fill", "Background", "primary", 0, 0, W, H), { id: "back-ring", name: "Decoration", type: "shape", shape: "ellipse", fill: "accent", opacity: 0.2, x: W * 0.62, y: -H * 0.12, w: short * 0.75, h: short * 0.75 }, { id: "back-dot", name: "Decoration", type: "shape", shape: "ellipse", fill: "accent", opacity: 0.12, x: -W * 0.18, y: H * 0.78, w: short * 0.6, h: short * 0.6 });

  if (!s) {
    const e = v.end ?? { cta: "", phone: "", website: "", place: "" }, room = bottom - top; const from = layers.length; let y = 0;
    if (logo) y += mark("words", 170, 0, true); else { const t = words("words-heading", brand.name, 88, 800, room * 0.26, { lineHeight: 1.2 }); layers.push(t); y += t.h; }
    for (const [id, text, size, weight, max, space] of [["words-cta", e.cta, 64, 700, 0.18, 54], ["words-phone", e.phone, 54, 700, 0.1, 44], ["words-website", e.website, 46, 500, 0.1, 20], ["words-place", e.place, 40, 500, 0.16, 20]] as const) if (text) { const t = words(id, text, size, weight, room * max); y += space * u; layers.push({ ...t, y }); y += t.h; }
    const start = Math.max(top, top + (room - y) / 2); for (const l of layers.slice(from)) l.y += start;
  } else {
    if (logo) top += mark("still", 78, top, false) + gap;
    if (v.subtitles && s.say) {
      const pad = 18 * u, t = words("still-say", s.say, 40, 500, (bottom - top) * 0.2, { color: "#ffffff", x: side + pad, w: wide - 2 * pad }); const y = bottom - t.h - 2 * pad;
      layers.push(rect("still-back", "Subtitle background", dark, side, y, wide, t.h + 2 * pad, { opacity: 0.8, radius: 18 * u }), { ...t, y: y + pad }); bottom = y - gap;
    }
    const room = bottom - top; const list = [s.heading && words("words-heading", s.heading, s.text ? 88 : 104, 800, room * (s.text ? 0.5 : 0.9), { lineHeight: 1.2 }), s.text && words("words-text", s.text, s.heading ? 48 : 64, 500, room * (s.heading ? 0.38 : 0.9), { lineHeight: 1.4 })].filter((l): l is TextLayer => Boolean(l));
    const h = list.reduce((a, l) => a + l.h, 0) + Math.max(0, list.length - 1) * gap; let y = s.look === "top" ? top : s.look === "lower" && media ? bottom - h : top + (room - h) / 2;
    if (media && (list.length || (v.subtitles && s.say))) {
      const spread = H * 0.26, shade = s.look === "center" ? rect("still-shade", "Shade", dark, 0, 0, W, H, { opacity: 0.52 }) : s.look === "top" ? rect("still-shade", "Shade", dark, 0, 0, W, Math.min(H, y + h + spread), { fade: "up" }) : rect("still-shade", "Shade", dark, 0, Math.max(0, y - spread), W, H - Math.max(0, y - spread), { fade: "down" });
      layers.splice(clip ? 0 : 1, 0, shade);
    }
    for (const l of list) { layers.push({ ...l, y }); y += l.h + gap; }
  }
  const round = (x: number) => Math.round(x * 10) / 10;
  return { v: 1, template: "video", width: W, height: H, palette: buildPalette(brand.primary, brand.secondary), background: media ? dark : "primary", layers: layers.map((l) => ({ ...l, x: round(l.x), y: round(l.y), w: Math.max(1, round(l.w)), h: Math.max(1, round(l.h)) })) };
}
