/** Pure document edits, kept apart from the editor so they can be tested. */
import type { Layer, PosterDocument, TextLayer } from "@vorynto/poster/model";
export type Box = { x: number; y: number; w: number; h: number };
export const members = (d: PosterDocument, id: string): Layer[] => { const l = d.layers.find((x) => x.id === id); return !l ? [] : l.group ? d.layers.filter((x) => x.group === l.group) : [l]; };
export const bounds = (ls: Box[]): Box => { const x = Math.min(...ls.map((l) => l.x)), y = Math.min(...ls.map((l) => l.y)); return { x, y, w: Math.max(...ls.map((l) => l.x + l.w)) - x, h: Math.max(...ls.map((l) => l.y + l.h)) - y }; };
/** One entry per thing a person would point at: a button and its label are one item, named after the label. */
export function items(d: PosterDocument) {
  const seen = new Set<string>(); const out: { id: string; name: string; box: Box; hidden: boolean; decoration: boolean }[] = [];
  for (const l of d.layers) {
    const key = l.group ?? l.id; if (seen.has(key)) continue; seen.add(key);
    const all = members(d, l.id); const main = all.find((x) => x.type === "text") ?? all.find((x) => x.type === "image") ?? l;
    out.push({ id: main.id, name: main.name, box: bounds(all), hidden: all.every((x) => x.hidden), decoration: main.type === "shape" || (main.type === "image" && main.w >= d.width && main.h >= d.height) });
  }
  return out;
}
const r1 = (v: number) => Math.round(v * 10) / 10;
export const update = (d: PosterDocument, ids: string[], f: (l: Layer) => Layer): PosterDocument => ({ ...d, layers: d.layers.map((l) => (ids.includes(l.id) ? f(l) : l)) });
const idsOf = (d: PosterDocument, id: string) => members(d, id).map((l) => l.id);
export const patchLayer = <T extends Layer>(d: PosterDocument, id: string, p: Partial<T>) => update(d, [id], (l) => ({ ...l, ...p }) as Layer);
export const patchItem = (d: PosterDocument, id: string, p: { hidden?: boolean; opacity?: number }) => update(d, idsOf(d, id), (l) => ({ ...l, ...p }));
export const move = (d: PosterDocument, id: string, dx: number, dy: number) => update(d, idsOf(d, id), (l) => ({ ...l, x: r1(l.x + dx), y: r1(l.y + dy) }));

export type Handle = "e" | "s" | "se";
/** The corner scales everything including type size. The side handles stretch the box and leave type size alone. */
export function resize(d: PosterDocument, id: string, handle: Handle, dx: number, dy: number): PosterDocument {
  const all = members(d, id); if (!all.length) return d; const b = bounds(all); const min = Math.min(d.width, d.height) * 0.02; const ids = all.map((l) => l.id);
  if (handle === "se") {
    const smallest = Math.max(...all.filter((l): l is TextLayer => l.type === "text").map((l) => 6 / l.size), min / Math.max(b.w, b.h), 0.02);
    const k = Math.min(20, Math.max(smallest, (b.w + b.h + dx + dy) / (b.w + b.h)));
    return update(d, ids, (l) => ({ ...l, x: r1(b.x + (l.x - b.x) * k), y: r1(b.y + (l.y - b.y) * k), w: Math.max(1, r1(l.w * k)), h: Math.max(1, r1(l.h * k)), ...("size" in l ? { size: r1(Math.min(2000, l.size * k)) } : {}), ...("radius" in l && l.radius ? { radius: r1(l.radius * k) } : {}) }) as Layer);
  }
  const by = handle === "e" ? Math.max(dx, min - b.w) : Math.max(dy, min - b.h);
  // Thin parts such as a marker line keep their width when the item is stretched.
  return update(d, ids, (l) => (handle === "e" ? (l.w > b.w * 0.5 ? { ...l, w: Math.max(1, r1(l.w + by)) } : l) : { ...l, h: Math.max(1, r1(l.h + by)) }));
}
export const remove = (d: PosterDocument, id: string): PosterDocument => { const ids = idsOf(d, id); const layers = d.layers.filter((l) => !ids.includes(l.id)); return layers.length ? { ...d, layers } : d; };
export function reorder(d: PosterDocument, id: string, by: 1 | -1): PosterDocument {
  const blocks: Layer[][] = []; for (const l of d.layers) { const last = blocks.at(-1); if (l.group && last?.[0]?.group === l.group) last.push(l); else blocks.push([l]); }
  const i = blocks.findIndex((b) => b.some((l) => l.id === id)); const j = i + by; if (i < 0 || j < 0 || j >= blocks.length) return d;
  [blocks[i], blocks[j]] = [blocks[j]!, blocks[i]!]; return { ...d, layers: blocks.flat() };
}
const fresh = (d: PosterDocument, prefix: string) => { let n = d.layers.length + 1; while (d.layers.some((l) => l.id === `${prefix}-${n}` || l.group === `${prefix}-${n}`)) n++; return `${prefix}-${n}`; };
export function duplicate(d: PosterDocument, id: string): { d: PosterDocument; id: string } {
  const all = members(d, id); let next = d; let main = id; const shift = Math.min(d.width, d.height) * 0.03; const group = all[0]?.group ? fresh(d, "copygroup") : undefined;
  for (const l of all) { const nid = fresh(next, "copy"); if (l.id === id) main = nid; next = { ...next, layers: [...next.layers, { ...l, id: nid, x: r1(l.x + shift), y: r1(l.y + shift), ...(group ? { group } : {}) }] }; }
  return { d: next, id: main };
}
export function add(d: PosterDocument, what: { type: "text" } | { type: "shape" } | { type: "image"; asset: { id: string; width: number; height: number } }): { d: PosterDocument; id: string } {
  const u = Math.min(d.width, d.height); const id = fresh(d, "new"); const c = (w: number, h: number) => ({ x: r1((d.width - w) / 2), y: r1((d.height - h) / 2), w: r1(w), h: r1(h) });
  let layer: Layer;
  if (what.type === "text") layer = { id, name: "Text", type: "text", role: "custom", text: "Your text", font: "sans", weight: 700, size: r1(u * 0.05), color: d.background === "primary" ? "onPrimary" : d.background === "ink" ? "#ffffff" : "ink", align: "left", valign: "middle", lineHeight: 1.3, ...c(u * 0.5, u * 0.08) };
  else if (what.type === "shape") layer = { id, name: "Shape", type: "shape", shape: "rect", fill: "accent", radius: 0, ...c(u * 0.3, u * 0.2) };
  else { const k = (u * 0.4) / Math.max(what.asset.width, what.asset.height); layer = { id, name: "Photo", type: "image", assetId: what.asset.id, fit: "cover", ...c(what.asset.width * k, what.asset.height * k) }; }
  return { d: { ...d, layers: [...d.layers, layer] }, id };
}
/** Pulls a box to the middle or the safe margin when it comes close. */
export function snap(d: PosterDocument, b: Box, tolerance: number) {
  const near = (from: number[], to: number[]) => { let best = 0, at: number | null = null, gap = tolerance; for (const f of from) for (const t of to) if (Math.abs(t - f) < gap) { gap = Math.abs(t - f); best = t - f; at = t; } return { best, at }; };
  const m = Math.min(d.width, d.height) * 0.065;
  const x = near([b.x, b.x + b.w / 2, b.x + b.w], [m, d.width / 2, d.width - m]), y = near([b.y, b.y + b.h / 2, b.y + b.h], [m, d.height / 2, d.height - m]);
  return { dx: x.best, dy: y.best, guideX: x.at, guideY: y.at };
}
