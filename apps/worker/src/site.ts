/** Checks a customer's website: opens its public pages slowly, the way a search engine would, and lists what to fix. Reads only; it never changes a site. */
import { NetError, type Fetcher, type Reply } from "./net.ts";
import { readPage, readRobots, readSitemap, wordsOf, type Page, type Robots } from "./page.ts";

export const BOT = "VoryntoBot";
export type SiteJob = { id: string; token: string; tenant_id: string; attempt: number; input: { url: string; topics: string[]; pages: number } };
/** Something the customer can act on. `retry` when trying again might help. */
export class SiteError extends Error { retry: boolean; constructor(code: string, retry = false) { super(code); this.retry = retry; } }
type Item = { url: string; from?: string; status?: number; note?: string };
export type Issue = { code: string; severity: "high" | "medium" | "low"; count: number; items: Item[] };
export type Answer = { topic: string; url: string | null; place: "title" | "heading" | "text" | null };
export type SiteResult = { pages: { url: string; status: number; title: string; words: number; ms: number; problems: number }[]; issues: Issue[]; answers: Answer[]; known: number; stopped: "limit" | "time" | "busy" | null };

const bare = (host: string) => host.replace(/^www\./, "");
const FILE = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|zip|rar|7z|gz|mp[34]|mov|avi|webm|docx?|xlsx?|pptx?|csv|apk|exe|dmg|css|js|json|xml|txt|woff2?)$/i;
const TRACKING = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|mc_[ce]id|igshid)$/i;
const clean = (url: string) => { const u = new URL(url); u.hash = ""; for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k); return u.href; };
const broken = (status: number) => status === 0 || (status >= 400 && ![401, 403, 429].includes(status)); // 401 and 403 often only mean robots are turned away

type Crawl = { home: Page; origin: string; pages: Page[]; dead: { url: string; status: number }[]; from: Map<string, string>; listed: Set<string>; known: number; stopped: SiteResult["stopped"]; robots: Robots; sitemap: boolean; openHttp: boolean };
type Options = { fetch: Fetcher; pause?: number; budget?: number };

async function crawl(start: string, most: number, { fetch, pause = 300, budget = 240_000 }: Options): Promise<Crawl> {
  const deadline = Date.now() + budget;
  const open = async (url: string): Promise<Reply> => { // the front door, robots.txt and sitemaps: follows redirects within the same site
    for (let i = 0; i < 6; i++) { const r = await fetch(url); if (r.status < 300 || r.status > 399 || !r.location) return r; const next = new URL(r.location, url); if (bare(next.hostname) !== bare(new URL(start).hostname)) throw new SiteError(`site_moved:${next.hostname}`); url = next.href; }
    throw new SiteError("site_error:redirects");
  };
  const quiet = (url: string) => open(url).catch(() => null);
  let first: Reply;
  try { first = await open(start); } catch (e) {
    if (!(e instanceof NetError)) throw e;
    // Many small sites answer only without https.
    const plain = e.kind === "unreachable" && start.startsWith("https:") ? await quiet(start.replace("https:", "http:")) : null;
    if (!plain) throw new SiteError(`site_${e.kind}`, e.kind === "unreachable"); first = plain;
  }
  const origin = new URL(first.url).origin, home = clean(first.url);
  const rules = await quiet(`${origin}/robots.txt`); if (!rules || rules.status >= 500) throw new SiteError("site_unreachable", true); // the rules can't be read, so nothing may be opened
  const robots = readRobots(rules.status === 200 && !/html/.test(rules.type) ? rules.body : "");
  if (!robots.allows(BOT, home)) throw new SiteError("site_refused");
  if ([401, 403, 429].includes(first.status)) throw new SiteError("site_refused");
  if (first.status !== 200) throw new SiteError(`site_error:${first.status}`, first.status >= 500); if (!/html/.test(first.type)) throw new SiteError("site_not_page");

  const inside = (url: string) => bare(new URL(url).hostname) === bare(new URL(origin).hostname) && new URL(url).port === new URL(origin).port && !FILE.test(new URL(url).pathname);
  const listed = new Set<string>(), maps = robots.sitemaps.length ? robots.sitemaps.slice(0, 5) : [`${origin}/sitemap.xml`]; let sitemap = false;
  for (let i = 0; i < maps.length && i < 8 && Date.now() < deadline; i++) {
    let at: string; try { at = new URL(maps[i]!, origin).href; } catch { continue; }
    const r = bare(new URL(at).hostname) === bare(new URL(origin).hostname) ? await quiet(at) : null; if (r?.status !== 200 || !/<(urlset|sitemapindex)[\s>]/i.test(r.body)) continue;
    sitemap = true; const m = readSitemap(r.body); if (m.index) maps.push(...m.urls.slice(0, 7)); else for (const u of m.urls) { try { const c = clean(new URL(u, origin).href); if (inside(c)) listed.add(c); } catch { /* not an address */ } }
  }
  const pages: Page[] = [], dead: Crawl["dead"] = [], from = new Map<string, string>(), seen = new Set([home]), queue: string[] = []; let stopped: SiteResult["stopped"] = null, later = [...listed];
  const add = (url: string, source: string) => { if (!from.has(url)) from.set(url, source); if (!seen.has(url) && seen.size < 5000) { seen.add(url); queue.push(url); } };
  const take = (r: Reply) => { const p = readPage(r); pages.push(p); for (const l of p.links) { const u = clean(l); if (inside(u) && u !== p.url) add(u, p.url); } };
  take({ ...first, url: home });
  const wait = Math.max(pause, Math.min(5, robots.delay(BOT)) * 1000), hands = robots.delay(BOT) ? 1 : 2; let working = 0;
  const hand = async () => {
    for (;;) {
      if (stopped) return;
      if (!queue.length && later.length) { const u = later.shift()!; if (!seen.has(u)) { seen.add(u); from.set(u, ""); queue.push(u); } continue; }
      const url = queue.shift(); if (!url) { if (!working) return; await new Promise((r) => setTimeout(r, 20)); continue; }
      if (!robots.allows(BOT, url)) continue;
      if (pages.length + dead.length + working >= most) { stopped = "limit"; return; } if (Date.now() > deadline) { stopped = "time"; return; }
      working++;
      try {
        const r = await fetch(url);
        if (r.status === 429 || r.status === 503) stopped = "busy"; // it asked us to slow down
        else if (r.status >= 300 && r.status < 400 && r.location) { try { const to = clean(new URL(r.location, url).href); if (inside(to)) add(to, from.get(url) ?? ""); } catch { dead.push({ url, status: r.status }); } }
        else if (broken(r.status)) dead.push({ url, status: r.status });
        else if (r.status === 200 && /html/.test(r.type)) take({ ...r, url });
      } catch (e) { if (!(e instanceof NetError)) throw e; dead.push({ url, status: 0 }); } finally { working--; }
      if (wait) await new Promise((r) => setTimeout(r, wait));
    }
  };
  await Promise.all(Array.from({ length: hands }, hand)); later = later.filter((u) => !seen.has(u));
  const plain = origin.startsWith("https:") ? await fetch(origin.replace("https:", "http:")).catch(() => null) : null;
  return { home: pages[0]!, origin, pages, dead, from, listed, known: seen.size + later.length, stopped, robots, sitemap, openHttp: plain?.status === 200 };
}

const AI = ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"];
export function findIssues(c: Crawl): Issue[] {
  const out: Issue[] = []; const { pages, home } = c; const shown = pages.filter((p) => !p.hidden);
  const add = (code: string, severity: Issue["severity"], items: Item[]) => { if (items.length) out.push({ code, severity, count: items.length, items: items.slice(0, 50) }); };
  const each = (code: string, severity: Issue["severity"], list: Page[], test: (p: Page) => boolean, note?: (p: Page) => string) => add(code, severity, list.filter(test).map((p) => ({ url: p.url, ...(note ? { note: note(p) } : {}) })));
  const twice = (key: (p: Page) => string) => { const by = new Map<string, Page[]>(); for (const p of shown) { const k = key(p).toLowerCase(); if (k) by.set(k, [...(by.get(k) ?? []), p]); } return [...by.values()].filter((g) => g.length > 1).flat().map((p) => ({ url: p.url, note: key(p) })); };
  const front = [{ url: home.url }];
  add("google_blocked", "high", c.robots.allows("Googlebot", home.url) ? [] : front);
  add("home_hidden", "high", home.hidden ? front : []);
  add("not_secure", "high", c.origin.startsWith("http:") ? front : []);
  add("broken_links", "high", c.dead.map((d) => ({ ...d, from: c.from.get(d.url) || "sitemap" })));
  each("title_missing", "high", shown, (p) => !p.title);
  each("needs_scripts", "medium", shown, (p) => p.words < 50 && p.scripts > 0);
  add("title_repeated", "medium", twice((p) => p.title));
  each("description_missing", "medium", shown, (p) => !p.description);
  each("heading_missing", "medium", shown, (p) => !p.headings.some((h) => h.level === 1 && h.text));
  each("not_mobile", "medium", pages, (p) => !p.viewport);
  each("slow", "medium", pages, (p) => p.ms > 3000, (p) => `${(p.ms / 1000).toFixed(1)} seconds`);
  add("http_open", "medium", c.openHttp ? [{ url: c.origin.replace("https:", "http:") }] : []);
  each("canonical_away", "medium", shown, (p) => p.canonical !== null && bare(new URL(p.canonical).hostname) !== bare(new URL(c.origin).hostname), (p) => p.canonical!);
  add("sitemap_missing", "medium", c.sitemap ? [] : front);
  each("data_broken", "medium", pages, (p) => p.badData > 0);
  each("thin", "low", shown, (p) => p.words < 100 && !(p.words < 50 && p.scripts > 0), (p) => `${p.words} words`);
  add("description_repeated", "low", twice((p) => p.description));
  each("title_long", "low", shown, (p) => p.title.length > 65, (p) => p.title);
  each("heading_many", "low", shown, (p) => p.headings.filter((h) => h.level === 1).length > 1);
  each("alt_missing", "low", pages, (p) => p.unlabelled.length > 0, (p) => `${p.unlabelled.length} of ${p.images} pictures`);
  each("language_missing", "low", pages, (p) => !p.lang);
  add("data_missing", "low", home.data.length || home.badData ? [] : front);
  each("page_hidden", "low", pages, (p) => p.hidden && p !== home);
  // Only fair to say when every page was opened.
  const linked = new Set(pages.flatMap((p) => p.links.map(clean).filter((u) => u !== p.url))); add("not_linked", "low", c.stopped ? [] : shown.filter((p) => c.listed.has(p.url) && p !== home && !linked.has(p.url)).map((p) => ({ url: p.url })));
  const shut = AI.filter((a) => !c.robots.allows(a, home.url)); add("ai_blocked", "low", shut.length ? [{ url: home.url, note: shut.join(", ") }] : []);
  return out;
}

const SMALL = new Set("a an and are at best by can do does for from how i in is it me my near of on or our the to we what when where which who why with you your".split(" "));
const stem = (w: string) => (/^[a-z]{4,}s$/.test(w) && !w.endsWith("ss") ? w.slice(0, -1) : w);
const key = (s: string) => wordsOf(s).filter((w) => !SMALL.has(w)).map(stem);
/** Which page covers each topic. In a title or heading the words may stand in any order. In the text they must follow each other. */
export function findAnswers(topics: string[], pages: Page[]): Answer[] {
  const read = pages.filter((p) => !p.hidden).map((p) => ({ url: p.url, title: new Set(key(p.title)), heads: p.headings.map((h) => new Set(key(h.text))), text: ` ${key(p.text).join(" ")} ` }));
  return topics.map((topic) => {
    const want = key(topic); const all = (s: Set<string>) => want.every((w) => s.has(w)); if (!want.length) return { topic, url: null, place: null };
    for (const [place, test] of [["title", (p) => all(p.title)], ["heading", (p) => p.heads.some(all)], ["text", (p) => p.text.includes(` ${want.join(" ")} `)]] as [Answer["place"], (p: (typeof read)[number]) => boolean][]) { const hit = read.find(test); if (hit) return { topic, url: hit.url, place }; }
    return { topic, url: null, place: null };
  });
}

export async function checkSite(job: SiteJob, options: Options): Promise<SiteResult> {
  const c = await crawl(job.input.url, job.input.pages, options); const issues = findIssues(c); const count = (url: string) => issues.filter((i) => i.items.some((x) => x.url === url)).length;
  return {
    pages: [...c.pages.map((p) => ({ url: p.url, status: p.status, title: p.title, words: p.words, ms: p.ms, problems: count(p.url) })), ...c.dead.map((d) => ({ url: d.url, status: d.status, title: "", words: 0, ms: 0, problems: 1 }))],
    issues, answers: findAnswers(job.input.topics, c.pages), known: c.known, stopped: c.stopped,
  };
}
