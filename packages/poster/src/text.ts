/**
 * Exact text. Every string is shaped with HarfBuzz and drawn as outlines, so a price or phone number looks the same
 * in the editor, the PNG and the PDF, on any machine, in every supported Indian script.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as hb from "harfbuzzjs";
import type { TextLayer } from "./model.ts";

const SCRIPTS = ["Tamil", "Telugu", "Kannada", "Malayalam", "Bengali", "Gujarati"];
const primary: Record<TextLayer["font"], Record<number, string>> = {
  sans: { 400: "Poppins_400Regular", 500: "Poppins_500Medium", 700: "Poppins_700Bold", 800: "Poppins_800ExtraBold" },
  serif: { 400: "PlayfairDisplay_500Medium", 500: "PlayfairDisplay_500Medium", 700: "PlayfairDisplay_700Bold", 800: "PlayfairDisplay_700Bold" },
  display: { 400: "Anton_400Regular", 500: "Anton_400Regular", 700: "Anton_400Regular", 800: "Anton_400Regular" },
};
type Loaded = { font: hb.Font; upem: number; covers: Set<number>; paths: Map<number, string> };
let directory = "";
const loaded = new Map<string, Loaded>();
export const useFonts = (dir: string) => { if (dir !== directory) { directory = dir; loaded.clear(); widths.clear(); } };
function load(name: string): Loaded {
  let f = loaded.get(name);
  if (!f) {
    if (!directory) throw new Error("Call useFonts() with the font folder first");
    const file = readFileSync(join(directory, `${name}.ttf`));
    const face = new hb.Face(new hb.Blob(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
    f = { font: new hb.Font(face), upem: face.upem, covers: new Set(face.collectUnicodes()), paths: new Map() };
    loaded.set(name, f);
  }
  return f;
}

type Face = Pick<TextLayer, "font" | "weight">;
const chain = (f: Face) => { const bold = f.weight >= 700; return [primary[f.font][f.weight]!, primary.sans[f.weight]!, ...SCRIPTS.map((s) => `NotoSans${s}_${bold ? "700Bold" : "400Regular"}`)]; };
const joins = (cp: number) => cp === 0x200c || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f);
type Run = { font: Loaded; text: string };
/** Splits a string into stretches that one font can draw. Unknown characters are dropped rather than drawn as boxes. */
function runs(text: string, face: Face): Run[] {
  const out: Run[] = []; const names = chain(face);
  for (const ch of text) {
    const cp = ch.codePointAt(0)!; const last = out.at(-1);
    if (last && (joins(cp) || (ch === " " && last.font.covers.has(32)))) { last.text += ch; continue; }
    const name = names.find((x) => load(x).covers.has(cp));
    if (!name) continue;
    const font = load(name);
    if (last?.font === font) last.text += ch; else out.push({ font, text: ch });
  }
  return out;
}
export const unsupported = (text: string, face: Face) => [...new Set([...text])].filter((c) => { const cp = c.codePointAt(0)!; return cp > 32 && !joins(cp) && !chain(face).some((x) => load(x).covers.has(cp)); });

function shapeRun(r: Run) {
  const buffer = new hb.Buffer(); buffer.addText(r.text); buffer.guessSegmentProperties(); hb.shape(r.font.font, buffer);
  return buffer.getGlyphInfosAndPositions();
}
const widths = new Map<string, number>();
/** Width of one line at size 1. */
function width1(text: string, face: Face): number {
  const key = `${face.font}${face.weight}|${text}`; let w = widths.get(key);
  if (w === undefined) {
    w = 0; for (const r of runs(text, face)) for (const g of shapeRun(r)) w += (g.xAdvance ?? 0) / r.font.upem;
    if (widths.size > 20000) widths.clear();
    widths.set(key, w);
  }
  return w;
}
export const lineWidth = (text: string, face: Face, size: number) => width1(text, face) * size;

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
/** Greedy wrap, then evened out so a headline never ends with one lonely word. */
export function wrap(text: string, face: Face, size: number, maxWidth: number, balance = false): { lines: string[]; broken: boolean } {
  let broken = false;
  const flow = (limit: number) => {
    const lines: string[] = [];
    for (const para of text.split("\n")) {
      let cur = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = cur ? `${cur} ${word}` : word;
        if (lineWidth(next, face, size) <= limit) { cur = next; continue; }
        if (cur) lines.push(cur);
        cur = word;
        if (lineWidth(word, face, size) > limit) {
          broken = true; cur = "";
          for (const { segment } of graphemes.segment(word)) { if (cur && lineWidth(cur + segment, face, size) > limit) { lines.push(cur); cur = ""; } cur += segment; }
        }
      }
      lines.push(cur);
    }
    return lines;
  };
  const lines = flow(maxWidth);
  if (!balance || broken || lines.length < 2 || lines.length > 5) return { lines, broken };
  let lo = maxWidth * 0.5, hi = maxWidth;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; broken = false; if (flow(mid).length <= lines.length && !broken) hi = mid; else lo = mid; }
  broken = false;
  return { lines: flow(hi), broken };
}

export const balanced = (role: string) => role === "headline" || role === "subhead" || role === "when" || role === "where";
export type Laid = { size: number; lines: string[]; height: number; overflow: boolean };
const shown = (l: Pick<TextLayer, "text" | "caps">) => (l.caps ? l.text.toUpperCase() : l.text);
/** Lays text into its box. Text that is too long shrinks, down to 55% of its set size; past that it is reported as overflowing. */
export function layoutText(l: TextLayer): Laid {
  const at = (size: number) => { const { lines, broken } = wrap(shown(l), l, size, l.w, balanced(l.role)); return { size, lines, broken, height: lines.length * size * l.lineHeight }; };
  const fits = (r: ReturnType<typeof at>) => !r.broken && r.height <= l.h + r.size * 0.25;
  let r = at(l.size);
  for (let s = 0.96; !fits(r) && s >= 0.55; s -= 0.04) r = at(l.size * s);
  return { size: r.size, lines: r.lines, height: r.height, overflow: !fits(r) };
}

const f2 = (v: number) => String(Math.round(v * 100) / 100);
export function drawText(l: TextLayer, fill: string): string {
  const t = layoutText(l); const step = t.size * l.lineHeight;
  const top = l.valign === "top" ? l.y : l.valign === "bottom" ? l.y + l.h - t.height : l.y + (l.h - t.height) / 2;
  let out = "";
  t.lines.forEach((text, i) => {
    const w = lineWidth(text, l, t.size); const start = l.align === "left" ? l.x : l.align === "right" ? l.x + l.w - w : l.x + (l.w - w) / 2;
    // Centres capital letters in the line box; every bundled font has a cap height close to 0.7.
    const baseline = top + i * step + step / 2 + t.size * (l.font === "display" ? 0.43 : 0.35);
    let x = start;
    for (const r of runs(text, l)) {
      const k = t.size / r.font.upem;
      for (const g of shapeRun(r)) {
        let d = r.font.paths.get(g.codepoint); if (d === undefined) { d = r.font.font.glyphToPath(g.codepoint); r.font.paths.set(g.codepoint, d); }
        if (d) out += `<path transform="translate(${f2(x + (g.xOffset ?? 0) * k)} ${f2(baseline - (g.yOffset ?? 0) * k)}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})" d="${d}"/>`;
        x += (g.xAdvance ?? 0) * k;
      }
    }
  });
  return `<g fill="${fill}"${l.opacity !== undefined ? ` opacity="${l.opacity}"` : ""}>${out}</g>`;
}
