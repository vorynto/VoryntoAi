import { arrange, type Arrangement, type Words } from "./compose.ts";
import { documentSchema, FORMATS, format, type Layer, type PosterDocument, type TextLayer } from "./model.ts";

/** Things a person added in the editor. Everything else came from a layout. */
const added = (l: Layer) => /^(new|copy)-/.test(l.id);
const scale = (w: number, h: number) => Math.min(Math.sqrt(w * h), Math.min(w, h) * 1.28);
const WORDS: readonly (keyof Words)[] = ["eyebrow", "headline", "subhead", "points", "offer", "when", "where", "cta", "contact", "terms"];

/** What a finished poster says and shows now, read from its layers, so edits count and deleted things stay away. */
function read(d: PosterDocument): Omit<Arrangement, "format"> {
  const own = d.layers.filter((l) => !l.hidden && !added(l)); const text = (role: string) => own.find((l): l is TextLayer => l.type === "text" && l.role === role)?.text;
  const logo = own.find((l) => l.type === "image" && l.id.startsWith("logo-")), photo = own.find((l) => l.type === "image" && l.id.startsWith("photo-"));
  const words = Object.fromEntries(WORDS.map((r) => [r, text(r) ?? ""])) as Words;
  // A narrow column puts the phone number and website on two lines. A wide one has room for both again.
  words.contact = words.contact?.replace(/\n/g, "   |   ");
  return { words, template: d.template, brandName: text("logo") ?? null, palette: d.palette, background: d.background, logo: logo?.type === "image" ? { id: logo.assetId, width: logo.w, height: logo.h } : null, photo: photo?.type === "image" ? { id: photo.assetId } : null };
}

/**
 * The same poster in another size. It is laid out again rather than stretched: words, pictures, colours and type choices carry over,
 * and positions are set afresh for the new shape. Things people added keep their place as near as the shape allows.
 */
export function resizePoster(d: PosterDocument, key: string): PosterDocument {
  const f = format(key); if (!f) throw new Error(`Unknown format ${key}`);
  const now = read(d); const next = arrange({ ...now, format: key });
  // What the layout would have drawn in the first place shows which colours and type were a person's choice.
  const from = FORMATS.find((x) => x.width === d.width && x.height === d.height) ?? (d.dpi ? format(`print_${Math.round((d.width / d.dpi) * 25.4)}x${Math.round((d.height / d.dpi) * 25.4)}`) : format(`custom_${d.width}x${d.height}`)); const plain = from ? arrange({ ...now, format: from.key }) : null;
  const pair = (l: Layer, list: Layer[]) => (l.type === "text" ? list.find((x) => x.type === "text" && !added(x) && x.role === l.role) : l.type === "shape" && l.name.endsWith(" background") ? list.find((x) => x.type === "shape" && !added(x) && x.name === l.name) : undefined);
  const styled = next.layers.map((l): Layer => {
    const was = plain && pair(l, plain.layers), is = pair(l, d.layers); if (!was || !is) return l;
    const keep = Object.fromEntries((l.type === "text" ? ["color", "font", "weight", "caps", "opacity"] : ["fill", "opacity"]).filter((k) => was[k as keyof Layer] !== is[k as keyof Layer]).map((k) => [k, is[k as keyof Layer]]));
    return { ...l, ...keep } as Layer;
  });
  const k = scale(f.width, f.height) / scale(d.width, d.height); const r1 = (v: number) => Math.round(v * 10) / 10; const done = new Set<string>(); const extra: Layer[] = [];
  for (const l of d.layers) {
    if (!added(l) || done.has(l.id)) continue;
    const all = l.group ? d.layers.filter((x) => added(x) && x.group === l.group) : [l]; all.forEach((x) => done.add(x.id));
    const x0 = Math.min(...all.map((x) => x.x)), y0 = Math.min(...all.map((x) => x.y)), w = Math.max(...all.map((x) => x.x + x.w)) - x0, h = Math.max(...all.map((x) => x.y + x.h)) - y0;
    const s = Math.min(k, f.width / w, f.height / h); const place = (at: number, size: number, was: number, room: number) => Math.min(Math.max(((at + size / 2) / was) * room - (size * s) / 2, 0), room - size * s);
    const x1 = place(x0, w, d.width, f.width), y1 = place(y0, h, d.height, f.height);
    extra.push(...all.map((x) => ({ ...x, x: r1(x1 + (x.x - x0) * s), y: r1(y1 + (x.y - y0) * s), w: Math.max(1, r1(x.w * s)), h: Math.max(1, r1(x.h * s)), ...("size" in x ? { size: Math.max(4, r1(x.size * s)) } : {}), ...("radius" in x && x.radius ? { radius: r1(x.radius * s) } : {}), ...("outline" in x && x.outline ? { outline: r1(x.outline * s) } : {}) }) as Layer));
  }
  return documentSchema.parse({ ...next, layers: [...styled, ...extra].slice(0, 60) });
}
