import type { Tone } from "@/components/ui";
export const CATEGORY = { question: "A question", problem: "Something isn’t working", billing: "Billing or payment", account: "My account or team", idea: "An idea" } as const;
export const PRIORITY = { low: "Low", normal: "Normal", urgent: "Urgent" } as const;
/** The same status reads differently on each side of the conversation. */
export const STATUS: Record<string, { customer: string; staff: string; tone: Tone }> = {
  open: { customer: "With our team", staff: "Needs a reply", tone: "neutral" }, waiting: { customer: "Waiting for you", staff: "Waiting for customer", tone: "warn" },
  solved: { customer: "Solved", staff: "Solved", tone: "good" }, closed: { customer: "Closed", staff: "Closed", tone: "neutral" },
};
export const SECTIONS = { start: "Getting started", guides: "Guides", billing: "Plans and billing", account: "Your account and team" } as const;
export type Article = { slug: string; section: keyof typeof SECTIONS; title: string; summary: string; body: string; updated_at: string };

type Asked = { id: string; follows: string | null; created_at: string };
/** The whole conversation a question belongs to, oldest first. */
export function conversation<T extends Asked>(all: T[], id: string): T[] {
  let first = all.find((q) => q.id === id); if (!first) return [];
  for (let b; (b = all.find((q) => q.id === first!.follows)); ) first = b;
  const out = [first]; for (let n; (n = all.find((q) => q.follows === out.at(-1)!.id)); ) out.push(n); return out;
}
/** The database lets people carry on after this long too. */
export const tooSlow = (at: string, now = Date.now()) => now - Date.parse(at) > 45_000;

/** How long until a reply is late, or how late it is. */
export function replyDue(at: string | null, now = Date.now()): { text: string; late: boolean } | null {
  if (!at) return null; const min = Math.round((Date.parse(at) - now) / 60_000), n = Math.abs(min);
  const span = n < 60 ? `${n} min` : n < 48 * 60 ? `${Math.round(n / 60)} h` : `${Math.round(n / 1440)} days`;
  return min < 0 ? { text: `Late by ${span}`, late: true } : { text: `Reply within ${span}`, late: false };
}

export type Block = { type: "heading"; text: string } | { type: "text"; text: string } | { type: "bullets"; items: string[] } | { type: "steps"; items: string[] };
/** Articles are plain text, so nothing a person types can become markup. */
export function blocks(body: string): Block[] {
  const out: Block[] = [];
  for (const part of body.replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
    let lines = part.split("\n").map((l) => l.trim());
    if (lines[0]!.startsWith("## ")) { out.push({ type: "heading", text: lines[0]!.slice(3).trim() }); lines = lines.slice(1); if (!lines.length) continue; }
    if (lines.every((l) => /^- /.test(l))) out.push({ type: "bullets", items: lines.map((l) => l.slice(2).trim()) });
    else if (lines.every((l) => /^\d+\. /.test(l))) out.push({ type: "steps", items: lines.map((l) => l.replace(/^\d+\. /, "").trim()) });
    else out.push({ type: "text", text: lines.join("\n") });
  }
  return out;
}
/** Splits out [words](address). Only pages of ours and https addresses become links. Anything else stays as it was typed. */
export function links(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = []; let at = 0;
  for (const m of text.matchAll(/\[([^\][\n]+)\]\((\/(?![/\\])[^\s()\\]*|https:\/\/[^\s()\\]+)\)/g)) { if (m.index > at) out.push({ text: text.slice(at, m.index) }); out.push({ text: m[1]!, href: m[2]! }); at = m.index + m[0].length; }
  if (at < text.length) out.push({ text: text.slice(at) }); return out;
}
/** Articles with every word that was searched for, best matches first. */
export function findArticles(all: Article[], query: string): Article[] {
  const words = query.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 1).slice(0, 12); if (!words.length) return [];
  const score = (a: Article) => { let n = 0; for (const w of words) { const hit = a.title.toLowerCase().includes(w) ? 5 : a.summary.toLowerCase().includes(w) ? 2 : a.body.toLowerCase().includes(w) ? 1 : 0; if (!hit) return 0; n += hit; } return n; };
  return all.map((a) => ({ a, n: score(a) })).filter((x) => x.n).sort((x, y) => y.n - x.n).map((x) => x.a);
}
