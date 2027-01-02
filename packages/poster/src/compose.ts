import { aspectOf, briefSchema, buildPalette, contrast, documentSchema, format, resolve, type Brief, type Color, type Layer, type PosterDocument, type TextLayer } from "./model.ts";
import type { Copy } from "./copy.ts";
import { TEMPLATES, type Decoration, type Role, type Slot, type Stack, type Template } from "./templates.ts";
import { balanced, lineWidth, wrap } from "./text.ts";

export type Asset = { id: string; width: number; height: number };
export type ComposeInput = { brief: Brief; copy: Copy; format: string; template: string; brand: { name: string; primary: string | null; secondary: string | null }; logo: Asset | null; photo: Asset | null };

export const names: Record<Role, string> = { logo: "Logo", eyebrow: "Label", headline: "Headline", subhead: "Supporting line", points: "Points", offer: "Offer", when: "Date and time", where: "Place", cta: "Call to action", contact: "Contact", terms: "Terms", rule: "Divider" };

/** Ranks layouts for a brief. Same input, same order. `prefer` nudges towards a style an AI concept asked for. */
export function rankTemplates(b: Brief, o: { hasPhoto: boolean; prefer?: Brief["style"] }): Template[] {
  const latin = b.language === "en";
  const facts = [b.when, b.where, b.offer, b.terms, ...b.points].filter(Boolean).length;
  return TEMPLATES.filter((t) => (o.hasPhoto || t.photo === "none") && (latin || !t.latinOnly)).map((t) => ({
    t, score: (t.styles[b.style] ?? 0) * 1.5 + (o.prefer ? (t.styles[o.prefer] ?? 0) : 0) + (t.objectives[b.objective] ?? 0) + (o.hasPhoto && t.photo === "required" ? 3 : 0) + (facts >= 5 && t.id === "notice" ? 2 : 0) - (facts >= 6 && t.id === "cover" ? 2 : 0) - (facts < 2 && t.id === "notice" ? 3 : 0),
  })).sort((a, z) => z.score - a.score || a.t.id.localeCompare(z.t.id)).map((x) => x.t);
}

/** Facts come from the brief exactly as typed. Only the four creative lines may come from a model. */
function content(i: ComposeInput): Record<Exclude<Role, "logo" | "rule">, string> {
  const { brief: b, copy: c } = i;
  return {
    eyebrow: c.eyebrow, headline: b.headline || c.headline, subhead: c.subhead, points: (b.points.length ? b.points : c.points).map((p) => `•  ${p}`).join("\n"),
    offer: b.offer, when: b.when, where: b.where, cta: b.cta || c.cta, contact: [b.phone, b.website].filter(Boolean).join("   |   "), terms: b.terms,
  };
}

type Built = { layers: Layer[]; height: number };
export function compose(input: ComposeInput): PosterDocument {
  const i = { ...input, brief: briefSchema.parse(input.brief) };
  return arrange({ words: content(i), format: i.format, template: i.template, brandName: i.brief.showLogo ? i.brand.name : null, palette: buildPalette(i.brand.primary, i.brand.secondary), logo: i.brief.showLogo ? i.logo : null, photo: i.photo });
}
export type Words = Partial<Record<Exclude<Role, "logo" | "rule">, string>>;
export type Arrangement = { words: Words; format: string; template: string; /** Printed when there is no logo. */ brandName: string | null; palette: PosterDocument["palette"]; background?: Color; logo: Asset | null; photo: { id: string } | null };
/** Lays words and pictures out in one size. A word that isn't there takes no space. */
export function arrange(i: Arrangement): PosterDocument {
  const f = format(i.format); if (!f) throw new Error(`Unknown format ${i.format}`);
  const t = TEMPLATES.find((x) => x.id === i.template); if (!t) throw new Error(`Unknown template ${i.template}`);
  const { width: W, height: H } = f; const layout = t.layouts[aspectOf(W, H)]; const u = Math.min(Math.sqrt(W * H), Math.min(W, H) * 1.28) / 1000;
  const { palette, words } = i;
  const [st, sr, sb, sl] = f.safe; const safe = { x: W * sl, y: H * st, w: W * (1 - sl - sr), h: H * (1 - st - sb) };
  const bg = i.background ?? layout.background;
  const inkOn = (c: Color): Color => ({ primary: "onPrimary", accent: "onAccent", ink: "#ffffff", onPrimary: contrast(palette.onPrimary, palette.primary) > 3 ? "primary" : "ink" } as Partial<Record<string, Color>>)[c] ?? "ink";
  /** Keeps a design's intended colour unless this brand's colours would make it unreadable. */
  const readable = (want: Color | undefined, on: Color): Color => (want && contrast(resolve(want, palette), resolve(on, palette)) >= 3.8 ? want : [inkOn(on), "ink" as Color, "#ffffff" as Color].sort((a, b) => contrast(resolve(b, palette), resolve(on, palette)) - contrast(resolve(a, palette), resolve(on, palette)))[0]!);
  let serial = 0; const id = (r: string) => `${r}-${++serial}`;

  const decorations: Layer[] = layout.decorations.flatMap((d: Decoration): Layer[] => {
    if (d.kind === "photo") return i.photo ? [{ id: id("photo"), name: "Photo", type: "image", assetId: i.photo.id, fit: "cover", x: d.box[0] * W, y: d.box[1] * H, w: d.box[2] * W, h: d.box[3] * H, radius: (d.radius ?? 0) * u, anchor: d.anchor ?? "center" }] : [];
    const common = { type: "shape" as const, name: "Decoration", fill: d.fill, ...(d.opacity !== undefined ? { opacity: d.opacity } : {}) };
    if (d.kind === "circle") { const r = d.r * Math.min(W, H); return [{ ...common, id: id("shape"), shape: "ellipse", x: d.at[0] * W - r, y: d.at[1] * H - r, w: 2 * r, h: 2 * r, ...(d.outline ? { outline: d.outline * u } : {}) }]; }
    if (d.kind === "polygon") return [{ ...common, id: id("shape"), shape: "polygon", x: 0, y: 0, w: W, h: H, points: d.points }];
    return [{ ...common, id: id("shape"), name: d.fade ? "Shade" : "Decoration", shape: "rect", x: d.box[0] * W, y: d.box[1] * H, w: d.box[2] * W, h: d.box[3] * H, ...(d.radius ? { radius: d.radius * u } : {}), ...(d.outline ? { outline: d.outline * u } : {}), ...(d.fade ? { fade: d.fade } : {}) }];
  });

  /** Lays out one stack with every size multiplied by k. */
  const build = (s: Stack, k: number): Built => {
    const box = { x: safe.x + s.box[0] * safe.w, w: s.box[2] * safe.w }; const layers: Layer[] = []; let y = 0;
    const left = (w: number) => (s.align === "left" ? box.x : s.align === "right" ? box.x + box.w - w : box.x + (box.w - w) / 2);
    for (const slot of s.slots) {
      const gap = layers.length ? (slot.gap ?? 0) * u * k : 0;
      if (slot.role === "logo") { const l = logo(slot, box.w, k, s.on ?? bg); if (!l) continue; y += gap; layers.push(...l.map((x) => ({ ...x, x: x.x + left(l[0]!.w), y: x.y + y }))); y += l[0]!.h; continue; }
      if (slot.role === "rule") { if (!layers.length) continue; y += gap; const w = slot.size * u * k; layers.push({ id: id("rule"), name: names.rule, type: "shape", shape: "rect", fill: "accent", x: left(w), y, w, h: 4 * u }); y += 4 * u; continue; }
      let text = (words[slot.role] ?? "").trim(); if (!text) continue;
      if (slot.role === "points" && s.align === "center") text = text.replace(/^•\s*/gm, "");
      const r = textSlot(slot, text, box.w, k, s.on ?? bg); y += gap; const group = r.layers.length > 1 ? { group: id("group") } : {};
      layers.push(...r.layers.map((x) => ({ ...x, ...group, x: x.x + left(r.width), y: x.y + y }))); y += r.height;
    }
    return { layers, height: y };
  };

  function logo(slot: Slot, max: number, k: number, on: Color): Layer[] | null {
    const h = slot.size * u * Math.max(k, 0.7);
    if (!i.logo) {
      if (!i.brandName) return null;
      const l: TextLayer = { id: id("logo"), name: "Brand name", type: "text", role: "logo", text: i.brandName, font: "sans", weight: 700, size: h * 0.5, color: readable(undefined, on), align: "left", valign: "middle", lineHeight: 1.2, x: 0, y: 0, w: max, h };
      const { lines } = wrap(l.text, l, l.size, max); l.h = lines.length * l.size * 1.2; l.w = Math.min(max, Math.max(...lines.map((x) => lineWidth(x, l, l.size))) + 2);
      return [l];
    }
    const pad = layout.logoPlate ? h * 0.2 : 0; let ih = h - 2 * pad, iw = (ih * i.logo.width) / i.logo.height; const cap = Math.min(max * 0.6, h * 4.5) - 2 * pad;
    if (iw > cap) { ih *= cap / iw; iw = cap; }
    const img: Layer = { id: id("logo"), name: names.logo, type: "image", assetId: i.logo.id, fit: "contain", x: pad, y: pad, w: iw, h: ih };
    const group = id("group");
    return pad ? [{ id: id("plate"), name: "Logo background", type: "shape", shape: "rect", group, fill: "#ffffff", radius: h * 0.18, x: 0, y: 0, w: iw + 2 * pad, h: ih + 2 * pad }, { ...img, group }] : [img];
  }

  function textSlot(slot: Slot, text: string, max: number, k: number, on: Color) {
    const filled = slot.look === "pill" || slot.look === "button";
    const face = { font: slot.font ?? "sans", weight: slot.weight ?? 500 } as const; const caps = Boolean(slot.caps); let shown = caps ? text.toUpperCase() : text;
    const lineHeight = slot.lineHeight ?? 1.35; let size = Math.max(slot.size * u * k, (slot.min ?? 0) * u * Math.min(1, k * 1.2));
    const pad = (s: number) => (slot.look === "button" ? { x: s * 1.0, y: s * 0.5 } : slot.look === "pill" ? { x: s * 0.42, y: s * 0.18 } : { x: 0, y: 0 });
    const bar = slot.look === "bar" ? 24 * u : 0;
    const limit = slot.lines ?? (slot.role === "offer" || slot.role === "cta" ? 1 : slot.role === "points" ? 8 : 3);
    const inner = () => max - 2 * pad(size).x - bar; const floor = Math.max((slot.min ?? 0) * u * 0.8, size * 0.4); if (slot.role === "contact" && wrap(shown, face, size, inner()).lines.length > 1) shown = text = text.replace(/\s+\|\s+/g, "\n");
    let r = wrap(shown, face, size, inner(), balanced(slot.role));
    while ((r.broken || r.lines.length > limit) && size > floor) { size *= 0.94; r = wrap(shown, face, size, inner(), balanced(slot.role)); }
    const p = pad(size); const natural = Math.max(...r.lines.map((x) => lineWidth(x, face, size))) + 1; const h = r.lines.length * size * lineHeight;
    // Plain text keeps the full column, so an edit in the studio has room to grow.
    const w = filled ? natural : max - bar;
    const layer: TextLayer = { id: id(slot.role), name: names[slot.role], type: "text", role: slot.role, text, ...face, size, color: readable(slot.color, filled ? slot.fill ?? "accent" : on), align: s_align(), valign: "middle", lineHeight, ...(caps ? { caps } : {}), x: p.x + bar, y: p.y, w, h };
    function s_align(): TextLayer["align"] { return filled ? "center" : layout.stacks.find((s) => s.slots.includes(slot))?.align ?? "left"; }
    const layers: Layer[] = [layer]; const height = h + 2 * p.y; const width = w + 2 * p.x + bar;
    if (filled) layers.unshift({ id: id("fill"), name: `${names[slot.role]} background`, type: "shape", shape: "rect", fill: slot.fill ?? "accent", radius: slot.look === "button" ? height / 2 : Math.min(size * 0.22, height / 2), x: 0, y: 0, w: width, h: height });
    if (bar) layers.unshift({ id: id("bar"), name: "Marker", type: "shape", shape: "rect", fill: "accent", radius: 3 * u, x: 0, y: h * 0.12, w: 6 * u, h: h * 0.76 });
    return { layers, height, width };
  }

  const stacks = layout.stacks.flatMap((s) => {
    const space = s.box[3] * safe.h; let k = 1, r = build(s, k);
    while (r.height > space && k > 0.45) { k -= 0.04; r = build(s, k); }
    // Short content grows a little, so a simple poster does not look half empty.
    while (k >= 1 && k < 1.22) { const n = build(s, k + 0.04); if (n.height > space * 0.86) break; k += 0.04; r = n; }
    const top = safe.y + s.box[1] * safe.h + (s.valign === "top" ? 0 : s.valign === "bottom" ? space - r.height : (space - r.height) / 2);
    return r.layers.map((l) => ({ ...l, y: l.y + top }));
  });
  const round = (v: number) => Math.round(v * 10) / 10;
  const layers = [...decorations, ...stacks].map((l) => ({ ...l, x: round(l.x), y: round(l.y), w: Math.max(1, round(l.w)), h: Math.max(1, round(l.h)), ...("size" in l ? { size: Math.max(4, round(l.size)) } : {}) }));
  return documentSchema.parse({ v: 1, template: t.id, width: W, height: H, ...(f.dpi ? { dpi: f.dpi } : {}), palette, background: bg, layers });
}
