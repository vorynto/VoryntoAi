import { Parser } from "htmlparser2";
/** What one page says about itself. Only what the page sends is read; its scripts are not run. */
export type Page = {
  url: string; status: number; ms: number; title: string; description: string; canonical: string | null; hidden: boolean; lang: string; viewport: boolean;
  headings: { level: number; text: string }[]; text: string; words: number; scripts: number; images: number; unlabelled: string[]; links: string[]; data: string[]; badData: number;
};
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
export const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const absolute = (href: string, base: string) => { try { const u = new URL(href.trim(), base); u.hash = ""; return /^https?:$/.test(u.protocol) && u.href.length <= 2000 ? u.href : null; } catch { return null; } };
function types(v: unknown, depth = 0): string[] {
  if (depth > 6 || typeof v !== "object" || v === null) return []; if (Array.isArray(v)) return v.flatMap((x) => types(x, depth + 1));
  const o = v as Record<string, unknown>; return [...[o["@type"]].flat().filter((t): t is string => typeof t === "string"), ...Object.values(o).flatMap((x) => types(x, depth + 1))];
}
export function readPage(r: { url: string; status: number; ms: number; body: string; robots: string }): Page {
  const p: Page = { url: r.url, status: r.status, ms: r.ms, title: "", description: "", canonical: null, hidden: /noindex|none/.test(r.robots), lang: "", viewport: false, headings: [], text: "", words: 0, scripts: 0, images: 0, unlabelled: [], links: [], data: [], badData: 0 };
  let base = r.url, skip = 0, title = 0, json: string | null = null, heading: { level: number; text: string } | null = null; const text: string[] = []; const SKIP = new Set(["script", "style", "noscript", "template", "svg", "iframe"]);
  const parser = new Parser({
    onopentag(tag, a) {
      if (tag === "script") { p.scripts++; if (/ld\+json/i.test(a.type ?? "")) json = ""; }
      if (SKIP.has(tag)) skip++;
      if (skip) return;
      if (tag === "html") p.lang = (a.lang ?? "").trim();
      else if (tag === "base" && a.href) base = absolute(a.href, r.url) ?? base;
      else if (tag === "title" && !p.title) title = 1;
      else if (tag === "meta") { const n = (a.name ?? "").toLowerCase(); if (n === "description") p.description ||= tidy(a.content ?? ""); else if (n === "viewport") p.viewport = true; else if (n === "robots" && /noindex|none/i.test(a.content ?? "")) p.hidden = true; }
      else if (tag === "link" && /(^|\s)canonical(\s|$)/i.test(a.rel ?? "") && a.href) p.canonical ??= absolute(a.href, base);
      else if (/^h[1-6]$/.test(tag)) heading = { level: Number(tag[1]), text: "" };
      else if (tag === "a" && a.href) { const u = absolute(a.href, base); if (u) p.links.push(u); }
      else if (tag === "img") { p.images++; if (a.alt === undefined && a.role !== "presentation" && a["aria-hidden"] !== "true") p.unlabelled.push((a.src ?? "").slice(0, 200)); else if (heading && a.alt) heading.text += ` ${a.alt}`; }
      text.push(" ");
    },
    ontext(t) { if (json !== null) json += t; if (skip) return; if (title) { p.title += t; return; } if (heading) heading.text += t; text.push(t); },
    onclosetag(tag) {
      if (tag === "script" && json !== null) { try { p.data.push(...types(JSON.parse(json))); } catch { p.badData++; } json = null; }
      if (SKIP.has(tag)) { skip = Math.max(0, skip - 1); return; }
      if (tag === "title") title = 0;
      if (heading && tag === `h${heading.level}`) { p.headings.push({ ...heading, text: tidy(heading.text) }); heading = null; }
      if (!skip) text.push(" ");
    },
  }, { decodeEntities: true });
  parser.write(r.body); parser.end();
  p.title = tidy(p.title); p.text = tidy(text.join("")); p.words = wordsOf(p.text).length; p.links = [...new Set(p.links)]; return p;
}

/** robots.txt, read the way search engines read it: the longest matching rule wins, and an allow wins a tie. */
export function readRobots(txt: string) {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[]; delay: number }[] = []; const sitemaps: string[] = []; let open = false;
  for (const line of txt.split(/\r?\n/).slice(0, 5000)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(line.replace(/#.*/, "")); if (!m) continue; const key = m[1]!.toLowerCase(), value = m[2]!;
    if (key === "sitemap") { sitemaps.push(value); continue; }
    if (key === "user-agent") { if (!open) groups.push({ agents: [], rules: [], delay: 0 }); open = true; groups.at(-1)!.agents.push(value.toLowerCase()); continue; }
    open = false; const g = groups.at(-1); if (!g) continue;
    if ((key === "allow" || key === "disallow") && value) g.rules.push({ allow: key === "allow", path: value }); else if (key === "crawl-delay") g.delay = Number(value) || 0;
  }
  const forAgent = (agent: string) => { const own = groups.filter((g) => g.agents.includes(agent.toLowerCase())); return own.length ? own : groups.filter((g) => g.agents.includes("*")); };
  /** Walks the pattern without a regular expression, so a hostile file can't make matching slow. */
  const matches = (path: string, rule: string) => {
    const end = rule.endsWith("$"); const parts = (end ? rule.slice(0, -1) : rule).split("*"); let at = parts[0]!.length; if (!path.startsWith(parts[0]!)) return false;
    for (const [i, part] of parts.slice(1).entries()) { if (end && i === parts.length - 2) return path.length - part.length >= at && path.endsWith(part); const n = path.indexOf(part, at); if (n < 0) return false; at = n + part.length; }
    return !end || at === path.length;
  };
  return {
    sitemaps, delay: (agent: string) => Math.max(0, ...forAgent(agent).map((g) => g.delay)),
    allows: (agent: string, url: string) => { const u = new URL(url); const path = u.pathname + u.search; let best = { allow: true, n: -1 }; for (const r of forAgent(agent).flatMap((g) => g.rules)) if (matches(path, r.path) && (r.path.length > best.n || (r.path.length === best.n && r.allow))) best = { allow: r.allow, n: r.path.length }; return best.allow; },
  };
}
export type Robots = ReturnType<typeof readRobots>;
export const readSitemap = (xml: string) => ({ index: /<sitemapindex[\s>]/i.test(xml), urls: [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]{1,2000}?)\s*(?:\]\]>)?\s*<\/loc>/gi)].slice(0, 5000).map((m) => m[1]!.replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'")) });
