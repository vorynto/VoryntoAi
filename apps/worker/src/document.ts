/** Takes the words out of a customer's document and splits them into parts a person can check. No model is used, and nothing in a file is ever run. */
import { strFromU8, unzipSync } from "fflate";
import { Parser } from "htmlparser2";

export type Kind = "product" | "service" | "price" | "question" | "policy" | "other";
export type Part = { kind: Kind; title: string; body: string };
export type Note = "long" | "hidden" | "pages";
export type Found = { parts: Part[]; notes: Note[] };
type Line = { text: string; heading?: boolean };
/** The message is a code the site turns into words. Trying again won't help. */
export class DocumentError extends Error {}
const MAX_PARTS = 200, MAX_PAGES = 100, BODY = 1100, MAX_UNPACKED = 60 * 1024 * 1024;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
// eslint-disable-next-line no-control-regex
const tidy = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b\ufeff]/g, "").replace(/[ \t\u00a0]+/g, " ").trim();
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);

export function guessKind(title: string, body: string): Kind {
  const t = `${title} ${body}`.toLowerCase();
  if (/\?\s*$/.test(title.trim())) return "question"; if (/return|refund|deliver|shipping|cancel|warranty|guarantee|terms|policy|exchange/.test(title.toLowerCase())) return "policy";
  if (/₹|\brs\.? ?\d|\binr\b|\bprice|\bmrp\b|\brate\b|\bcost/.test(t)) return "price"; return /\bservice/.test(title.toLowerCase()) ? "service" : "other";
}
/** Joins lines under their heading. A long stretch becomes several parts. */
export function toParts(lines: Line[], name: string): Found {
  const parts: Part[] = []; let title = "", body: string[] = [], size = 0;
  const close = () => { const text = body.join("\n").trim(); body = []; size = 0; if (!text) return; const head = cut(title || text.split("\n")[0]! || name, 160); if (text === head) return void (text.length > 25 && parts.push({ kind: guessKind(head, text), title: head, body: text })); parts.push({ kind: guessKind(head, text), title: head, body: text }); };
  for (const l of lines) {
    const text = tidy(l.text); if (!text) continue;
    if (l.heading && text.length <= 160) { close(); title = text; continue; }
    for (const piece of text.match(/[\s\S]{1,1000}(?:\s|$)|[\s\S]{1,1000}/g) ?? []) { if (size + piece.length > BODY && size) close(); body.push(piece.trim()); size += piece.length + 1; }
  }
  close(); return { parts: parts.slice(0, MAX_PARTS), notes: parts.length > MAX_PARTS ? ["long"] : [] };
}
/** Each row says what its columns mean, so a price never stands alone. */
function labelRows(rows: string[][]) {
  const clean = rows.map((r) => r.map(tidy)).filter((r) => r.some(Boolean)); const number = (s: string) => /^(?:[₹$€£]|rs\.?)?\s?[\d,.]+%?$/i.test(s);
  const h = clean.findIndex((r) => r.filter(Boolean).length >= 2); const head = h >= 0 && clean.length > h + 1 && !clean[h]!.some(number) ? clean[h]! : null;
  return { intro: clean.slice(0, Math.max(0, h)).map((r) => r.filter(Boolean).join(", ")), data: (head ? clean.slice(h + 1) : clean.slice(Math.max(0, h))).map((r) => ({ first: cut(r.find(Boolean)!, 50), text: cut(r.map((v, i) => (v ? (head?.[i] ? `${head[i]}: ${v}` : v) : "")).filter(Boolean).join(", "), 1000) })) };
}
export function tableParts(rows: string[][], name: string): Part[] {
  const { intro, data } = labelRows(rows); const parts: Part[] = []; let group: { first: string; text: string }[] = [], size = 0;
  const close = () => { if (!group.length) return; const a = group[0]!.first, b = group.at(-1)!.first, title = cut(`${name}: ${a}${b !== a ? ` to ${b}` : ""}`, 160), body = group.map((g) => g.text).join("\n"); parts.push({ kind: guessKind(title, body), title, body }); group = []; size = 0; };
  if (intro.length) parts.push({ kind: guessKind(name, intro.join("\n")), title: cut(name, 160), body: cut(intro.join("\n"), BODY) });
  for (const r of data) { if (size + r.text.length > 900 && size) close(); group.push(r); size += r.text.length + 1; }
  close(); return parts;
}
export function readCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "", sep = [",", ";", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0]; const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]!; if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; } else if (c === sep) { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows;
}
function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b); try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}

/* ---- Word and Excel files are zips of XML ---- */
function unpack(b: Uint8Array, want: (name: string) => boolean): Record<string, string> {
  let total = 0; let files;
  try { files = unzipSync(b, { filter: (f) => { if (!want(f.name)) return false; total += f.originalSize; if (total > MAX_UNPACKED) throw new DocumentError("too_long"); return true; } }); } catch (e) { if (e instanceof DocumentError) throw e; throw new DocumentError(b[0] === 0xd0 && b[1] === 0xcf ? "locked" : "broken"); }
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strFromU8(v)]));
}
type Attrs = Record<string, string>;
const walk = (xml: string, on: { open?: (tag: string, a: Attrs) => void; text?: (t: string) => void; close?: (tag: string) => void }) => { const p = new Parser({ onopentag: (n, a) => on.open?.(n, a), ontext: (t) => on.text?.(t), onclosetag: (n) => on.close?.(n) }, { xmlMode: true, decodeEntities: true }); p.write(xml); p.end(); };

export function readWord(b: Uint8Array): Line[] {
  const xml = unpack(b, (n) => n === "word/document.xml")["word/document.xml"]; if (!xml) throw new DocumentError("broken");
  const lines: Line[] = []; let text = "", on = false, heading = false, skip = 0, cells: string[] | null = null, cell = "", depth = 0, table: string[][] = [];
  walk(xml, {
    open: (t, a) => {
      if (t === "w:del" || t === "w:moveFrom") skip++; else if (t === "w:p") { text = ""; heading = false; } else if (t === "w:pStyle") heading = /^(heading|title|subtitle)/i.test(a["w:val"] ?? ""); else if (t === "w:t") on = true;
      else if (t === "w:tab") text += " "; else if (t === "w:br") text += "\n"; else if (t === "w:tbl") { if (!depth++) table = []; } else if (t === "w:tr" && depth === 1) cells = []; else if (t === "w:tc" && depth === 1) cell = "";
    },
    text: (t) => { if (on && !skip) text += t; },
    close: (t) => {
      if (t === "w:t") on = false; else if (t === "w:del" || t === "w:moveFrom") skip--; else if (t === "w:p") { if (depth) cell += `${cell && text ? " " : ""}${text}`; else for (const x of text.split("\n")) lines.push({ text: x, heading }); text = ""; }
      else if (t === "w:tc" && depth === 1) cells?.push(tidy(cell)); else if (t === "w:tr" && depth === 1) { if (cells?.some(Boolean)) table.push(cells); cells = null; } else if (t === "w:tbl" && !--depth) { const x = labelRows(table); for (const text of [...x.intro, ...x.data.map((d) => d.text)]) lines.push({ text }); }
    },
  });
  return lines;
}
const column = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
type Look = "date" | "percent" | "";
/** What is hidden in a sheet is often what the owner pays, so it is left out. */
export function readExcel(b: Uint8Array): { sheets: { name: string; rows: string[][] }[]; hidden: boolean } {
  const f = unpack(b, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(n)); if (!f["xl/workbook.xml"]) throw new DocumentError("broken");
  const strings: string[] = []; let s = "", on = false, phonetic = false;
  walk(f["xl/sharedStrings.xml"] ?? "", { open: (t) => { if (t === "si") s = ""; else if (t === "rPh") phonetic = true; else if (t === "t") on = !phonetic; }, text: (x) => { if (on) s += x; }, close: (t) => { if (t === "t") on = false; else if (t === "rPh") phonetic = false; else if (t === "si") strings.push(s); } });
  const custom = new Map<string, string>(), looks: Look[] = []; let inCells = false;
  walk(f["xl/styles.xml"] ?? "", { open: (t, a) => { if (t === "numFmt") custom.set(a.numFmtId ?? "", a.formatCode ?? ""); else if (t === "cellXfs") inCells = true; else if (t === "xf" && inCells) { const id = Number(a.numFmtId), code = (custom.get(a.numFmtId ?? "") ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""); looks.push((id >= 14 && id <= 17) || id === 22 || /[dy]/i.test(code) ? "date" : id === 9 || id === 10 || code.includes("%") ? "percent" : ""); } }, close: (t) => { if (t === "cellXfs") inCells = false; } });
  const targets = new Map<string, string>(); walk(f["xl/_rels/workbook.xml.rels"] ?? "", { open: (t, a) => { if (t === "Relationship") targets.set(a.Id ?? "", (a.Target ?? "").replace(/^\/?(xl\/)?/, "xl/")); } });
  const list: { name: string; file: string }[] = []; let hidden = false, old = false;
  walk(f["xl/workbook.xml"], { open: (t, a) => { if (t === "workbookPr") old = a.date1904 === "1" || a.date1904 === "true"; if (t === "sheet") { if (a.state && a.state !== "visible") hidden = true; else list.push({ name: a.name ?? "", file: targets.get(a["r:id"] ?? "") ?? "" }); } } });
  const show = (v: string, look: Look) => { const n = Number(v); if (!v || !Number.isFinite(n)) return v; if (look === "date" && n >= 1) return new Date(Math.round((n - (old ? 24107 : 25569)) * 86_400) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); return look === "percent" ? `${Number((n * 100).toPrecision(12))}%` : String(Number(n.toPrecision(12))); };
  const sheets = list.map(({ name, file }) => {
    const rows: string[][] = [], gone = new Set<number>(); let row: string[] | null = null, type = "", style = 0, at = 0, v = "", read = false;
    walk(f[file] ?? "", {
      open: (t, a) => { if (t === "col" && a.hidden === "1") { hidden = true; for (let i = Number(a.min); i <= Math.min(Number(a.max), 16384); i++) gone.add(i - 1); } else if (t === "row") { if (a.hidden === "1") { hidden = true; row = null; } else row = []; at = -1; } else if (t === "c") { type = a.t === "n" ? "" : (a.t ?? ""); style = Number(a.s) || 0; at = a.r ? column(a.r) : at + 1; v = ""; } else if (t === "v" || t === "t") read = true; },
      text: (x) => { if (read) v += x; },
      close: (t) => { if (t === "v" || t === "t") read = false; else if (t === "c" && row && at >= 0 && at < 200 && !gone.has(at)) { const x = type === "s" ? (strings[Number(v)] ?? "") : type === "b" ? (v === "1" ? "Yes" : "No") : type === "e" ? "" : type ? v : show(v, looks[style] ?? ""); if (x) { while (row.length < at) row.push(""); row[at] = x; } } else if (t === "row" && row) { if (row.some(Boolean) && rows.length < 5000) rows.push([...row]); row = null; } },
    });
    return { name, rows };
  });
  return { sheets, hidden };
}

/* ---- PDF ---- */
type Piece = { str: string; transform: number[]; width: number; height: number };
/** Puts a page's pieces of text back into lines. A wide gap is a new column. */
export function pageLines(items: Piece[]): { text: string; size: number }[] {
  const rows: { y: number; size: number; pieces: Piece[] }[] = [];
  for (const i of items) { if (!i.str.trim()) continue; const y = i.transform[5]!, size = i.height || Math.abs(i.transform[3]!) || 10; const r = rows.slice(-40).find((x) => Math.abs(x.y - y) < Math.min(x.size, size) * 0.45); if (r) { r.pieces.push(i); r.size = Math.max(r.size, size); } else rows.push({ y, size, pieces: [i] }); }
  return rows.sort((a, b) => b.y - a.y).map((r) => { let text = "", end = -1; for (const p of r.pieces.sort((a, b) => a.transform[4]! - b.transform[4]!)) { const gap = p.transform[4]! - end; text += (end < 0 ? "" : gap > r.size * 1.6 ? " | " : gap > r.size * 0.12 && !text.endsWith(" ") ? " " : "") + p.str; end = p.transform[4]! + p.width; } return { text: tidy(text), size: r.size }; });
}
export function pdfLines(pages: { text: string; size: number }[][]): Line[] {
  const all = pages.flat(); if (!all.length) return []; const weight = new Map<number, number>(); for (const l of all) { const k = Math.round(l.size * 2) / 2; weight.set(k, (weight.get(k) ?? 0) + l.text.length); } const normal = [...weight].sort((a, b) => b[1] - a[1])[0]![0];
  // The same line at the top or bottom of most pages is a header or footer. Only a footer's number may change.
  const edges = (p: { text: string }[]) => new Set([...p.slice(0, 2).map((l) => `top ${l.text}`), ...p.slice(-2).map((l) => `end ${l.text.replace(/\d+/g, "#")}`)]); const seen = new Map<string, number>(); for (const p of pages) for (const k of edges(p)) seen.set(k, (seen.get(k) ?? 0) + 1);
  const often = (k: string) => pages.length >= 4 && (seen.get(k) ?? 0) > pages.length / 2; const kept = pages.flatMap((p) => p.filter((l, i) => !(i < 2 && p.slice(0, i + 1).every((x) => often(`top ${x.text}`))) && !(i >= p.length - 1 && p.length > 1 && often(`end ${l.text.replace(/\d+/g, "#")}`))));
  const lines = kept.filter((l) => !/^(page )?\d{1,3}( of \d+)?$/i.test(l.text)).map((l) => ({ text: l.text, heading: l.size >= normal * 1.18 && l.text.length <= 120 && !/[.,;:|]$/.test(l.text) }));
  // A line that reaches the edge of the page goes on in the next one. Table rows stay as they are.
  const wide = Math.max(...lines.map((l) => l.text.length), 0) * 0.75, out: typeof lines = []; let full = false;
  for (const l of lines) { const last = out.at(-1), row = l.text.includes(" | "); if (last && full && wide > 40 && !row && !l.heading && !/^[•●▪*–-]\s/.test(l.text)) last.text += ` ${l.text}`; else out.push({ ...l }); full = !row && !l.heading && l.text.length >= wide; }
  return out;
}
async function readPdf(b: Uint8Array): Promise<{ lines: Line[]; cut: boolean }> {
  const { getDocumentProxy } = await import("unpdf"); let doc;
  try { doc = await getDocumentProxy(b, { verbosity: 0 }); } catch (e) { throw new DocumentError((e as Error).name === "PasswordException" ? "locked" : "broken"); }
  const pages: { text: string; size: number }[][] = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) { const page = await doc.getPage(n), t = await page.getTextContent(); pages.push(pageLines(t.items.filter((i): i is typeof i & Piece => "str" in i))); page.cleanup(); }
  return { lines: pdfLines(pages), cut: doc.numPages > MAX_PAGES };
}
/** Old Indian fonts and some PDFs store shapes instead of letters. What comes out is nonsense, and is better refused. */
const nonsense = (s: string) => { const t = s.replace(/\s/g, ""); return t.length > 0 && (t.match(/[\ufffd\ue000-\uf8ff\u0080-\u009f]/g)?.length ?? 0) / t.length > 0.05; };

export async function readDocument(b: Uint8Array, mime: string, file: string): Promise<Found> {
  const name = tidy(file.replace(/\.[a-z0-9]{2,5}$/i, "")) || "Document"; let found: Found;
  if (mime === "text/csv") found = { parts: tableParts(readCsv(decode(b).replace(/^\uFEFF/, "")), name), notes: [] };
  else if (mime === XLSX) { const x = readExcel(b); found = { parts: x.sheets.flatMap((s) => tableParts(s.rows, x.sheets.length > 1 || !/^sheet ?\d*$/i.test(s.name) ? cut(s.name, 60) : name)), notes: x.hidden ? ["hidden"] : [] }; }
  else if (mime === DOCX) found = toParts(readWord(b), name);
  else if (mime === "application/pdf") { const p = await readPdf(b); found = toParts(p.lines, name); if (p.cut) found.notes.push("pages"); }
  else if (mime === "text/plain") { const lines = decode(b).split(/\r?\n/); found = toParts(lines.map((text, i) => { const t = text.trim(); return { text: t.replace(/^#+\s*/, ""), heading: /^#+\s/.test(t) || (t.length > 0 && t.length <= 70 && !/[.,;:!]$/.test(t) && !lines[i - 1]?.trim() && Boolean(lines[i + 1]?.trim())) }; }), name); }
  else throw new DocumentError("broken");
  if (!found.parts.length) throw new DocumentError("no_text"); if (nonsense(found.parts.map((p) => p.body).join(""))) throw new DocumentError("unreadable");
  return { parts: found.parts.slice(0, MAX_PARTS).map((p) => ({ ...p, title: p.title.slice(0, 160), body: p.body.slice(0, 2000) })), notes: [...new Set([...found.notes, ...(found.parts.length > MAX_PARTS ? ["long" as const] : [])])] };
}
