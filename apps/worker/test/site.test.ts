import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { aboutBrand, avoided, type Business } from "../src/ask.ts";
import { fetcher, isPublic } from "../src/net.ts";
import { readPage, readRobots } from "../src/page.ts";
import { checkSite, findAnswers, type SiteJob } from "../src/site.ts";

let server: Server | undefined; afterEach(() => { server?.close(); server = undefined; });
type Answer = { status?: number; type?: string; location?: string; body?: string; gzip?: boolean };
async function serve(pages: Record<string, Answer | string>) {
  const seen: string[] = [];
  server = createServer((q, s) => {
    seen.push(q.url!); const p = pages[q.url!] ?? { status: 404, body: "<h1>Not here</h1>" }; const a = typeof p === "string" ? { body: p } : p;
    const type = a.type ?? (q.url!.endsWith(".txt") ? "text/plain" : q.url!.endsWith(".xml") ? "application/xml" : "text/html; charset=utf-8");
    s.writeHead(a.status ?? 200, { "content-type": type, ...(a.location ? { location: a.location } : {}), ...(a.gzip ? { "content-encoding": "gzip" } : {}) }).end(a.gzip ? gzipSync(a.body ?? "") : a.body);
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r)); return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}
const fetch = fetcher({ agent: "Test", local: true, timeout: 2000 });
const check = (url: string, o: Partial<SiteJob["input"]> = {}) => checkSite({ id: "j", token: "t", tenant_id: "x", attempt: 1, input: { url, topics: [], pages: 50, ...o } }, { fetch, pause: 0 });
const filler = "Our bakery makes bread and cakes every morning. ".repeat(20);
const page = (o: { title?: string; description?: string; h1?: string; body?: string; head?: string } = {}) => `<!doctype html><html lang="en"><head><title>${o.title ?? "Annam Bakery in Chennai"}</title><meta name="viewport" content="width=device-width"><meta name="description" content="${o.description ?? "Fresh bread daily"}">${o.head ?? ""}</head><body><h1>${o.h1 ?? "Fresh bread"}</h1><p>${filler}</p>${o.body ?? ""}</body></html>`;

describe("what may be opened", () => {
  it("refuses every kind of private address, and allows public ones", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "fc00::1", "fe80::1", "64:ff9b::a00:1", "2002:7f00:1::", "2001::1", "2001:db8::1", "ff02::1", "nonsense"]) expect(isPublic(ip), ip).toBe(false);
    for (const ip of ["8.8.8.8", "172.15.0.1", "172.32.0.1", "100.128.0.1", "76.76.21.21", "2606:4700::1111", "2404:6800:4007::200e"]) expect(isPublic(ip), ip).toBe(true);
  });
  it("never connects to one, whichever way the address is written", async () => {
    const h = await serve({ "/": page() }); const port = new URL(h.url).port; const strict = fetcher({ agent: "Test" });
    for (const u of [h.url, "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://localhost/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://169.254.169.254/latest/meta-data/", `http://localhost:${port}/`, "http://user:pass@example.com/", "ftp://example.com/", "http://example.com:8080/"]) await expect(strict(u), u).rejects.toMatchObject({ kind: "private" });
    expect(h.seen).toEqual([]);
  });
  it("unpacks compressed pages, and stops reading an endless one", async () => {
    const h = await serve({ "/": { body: page(), gzip: true }, "/huge": { body: "x".repeat(20_000_000), gzip: true } });
    expect((await fetch(h.url + "/")).body).toContain("Fresh bread"); expect((await fetch(h.url + "/huge")).body.length).toBeLessThan(4_000_000);
  });
});

describe("reading", () => {
  const read = (body: string) => readPage({ url: "https://a.in/x/", status: 200, ms: 1, body, robots: "" });
  it("takes the facts from a page and ignores its scripts", () => {
    const p = read(`<html lang=ta><head><base href="/shop/"><title>Tea &amp; coffee</title><link rel="canonical" href="/tea"><script type="application/ld+json">{"@graph":[{"@type":"LocalBusiness","address":{"@type":"PostalAddress"}}]}</script><script>document.write("<h1>no</h1>")</script><script type="application/ld+json">{bad</script></head><body><h1>Our <b>tea</b></h1><img src=a.png><img src=b.png alt=""><a href="green#top">Green</a><a href="mailto:x@y.z">m</a><svg><title>icon</title></svg><p>One<br>two</p></body></html>`);
    expect(p).toMatchObject({ title: "Tea & coffee", lang: "ta", canonical: "https://a.in/tea", headings: [{ level: 1, text: "Our tea" }], images: 2, unlabelled: ["a.png"], links: ["https://a.in/shop/green"], data: ["LocalBusiness", "PostalAddress"], badData: 1, hidden: false });
    expect(p.text).toBe("Our tea Green m One two");
  });
  it("follows robots.txt the way search engines do", () => {
    const r = readRobots("User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.php$\nCrawl-delay: 2\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n\nSitemap: https://a.in/map.xml # here");
    const ok = (a: string, p: string) => r.allows(a, `https://a.in${p}`);
    expect([ok("VoryntoBot", "/"), ok("VoryntoBot", "/private/x"), ok("VoryntoBot", "/private/open/1"), ok("VoryntoBot", "/a.php"), ok("VoryntoBot", "/a.php?x=1"), ok("GPTBot", "/"), ok("ClaudeBot", "/x")]).toEqual([true, false, true, false, true, false, false]);
    expect(r.sitemaps).toEqual(["https://a.in/map.xml"]); expect(r.delay("VoryntoBot")).toBe(2); expect(readRobots("").allows("x", "https://a.in/")).toBe(true);
    const slow = readRobots(`User-agent: *\nDisallow: /${"*a".repeat(500)}$`); const t = Date.now(); slow.allows("x", `https://a.in/${"a".repeat(1900)}b`); expect(Date.now() - t).toBeLessThan(200);
  });
  it("finds the page that covers a topic, and says when none does", () => {
    const pages = [read(page({ title: "Wedding cakes in Chennai", h1: "Order a cake", body: "<h2>Eggless birthday cakes</h2><p>We deliver across Velachery daily.</p>" }))];
    expect(findAnswers(["wedding cake chennai", "birthday cake eggless", "deliver across Velachery", "gluten free bread", "how to"], pages).map((a) => a.place)).toEqual(["title", "heading", "text", null, null]);
  });
});

describe("checking a site", () => {
  it("opens linked and listed pages once, and reports exactly what is wrong", async () => {
    const site: Record<string, Answer | string> = {
      "/robots.txt": "User-agent: *\nDisallow: /admin\n\nUser-agent: GPTBot\nDisallow: /",
      "/": page({ head: '<script type="application/ld+json">{"@type":"Bakery"}</script>', body: '<a href="/about?utm_source=x">a</a><a href="/about">b</a><a href="/gone">c</a><a href="/old">d</a><a href="/admin/x">e</a><a href="/menu.pdf">f</a><a href="https://elsewhere.example/">g</a><img src="x.png">' }),
      "/about": page({ title: "Annam Bakery in Chennai", description: "", h1: "" }), "/old": { status: 301, location: "/new" }, "/new": page({ title: "Contact us", description: "Where to find us" }), "/alone": page({ title: "Hidden offer page", description: "Only in the sitemap" }),
    };
    const h = await serve(site); site["/sitemap.xml"] = `<?xml version="1.0"?><urlset><url><loc>${h.url}/</loc></url><url><loc>${h.url}/alone</loc></url></urlset>`;
    const r = await check(h.url, { topics: ["contact us page", "bakery chennai", "catering"] }); const by = Object.fromEntries(r.issues.map((i) => [i.code, i]));
    expect(r.stopped).toBeNull(); expect(r.pages.map((p) => new URL(p.url).pathname).sort()).toEqual(["/", "/about", "/alone", "/gone", "/new"]);
    expect(h.seen.filter((u) => u === "/about")).toHaveLength(1); for (const never of ["/admin/x", "/menu.pdf"]) expect(h.seen).not.toContain(never);
    expect(by.broken_links).toMatchObject({ severity: "high", count: 1, items: [{ url: `${h.url}/gone`, from: `${h.url}/`, status: 404 }] });
    expect(by.title_repeated!.count).toBe(2); expect(by.description_missing!.items).toEqual([{ url: `${h.url}/about` }]); expect(by.heading_missing!.count).toBe(1); expect(by.alt_missing!.items[0]!.note).toBe("1 of 1 pictures"); expect(by.not_linked!.items).toEqual([{ url: `${h.url}/alone` }]); expect(by.ai_blocked!.items[0]!.note).toBe("GPTBot");
    expect(Object.keys(by).sort()).toEqual(["ai_blocked", "alt_missing", "broken_links", "description_missing", "heading_missing", "not_linked", "not_secure", "title_repeated"]);
    expect(r.answers.map((a) => a.place)).toEqual([null, "title", null]);
  });
  it("stops at its limit and says so", async () => {
    const site: Record<string, string> = { "/robots.txt": "" }; for (let i = 0; i < 30; i++) site[i ? `/p${i}` : "/"] = page({ body: `<a href="/p${i + 1}">n</a><a href="/p${i + 2}">m</a>` });
    const h = await serve(site); const r = await check(h.url, { pages: 5 }); expect(r.stopped).toBe("limit"); expect(r.pages.length).toBeLessThanOrEqual(5); expect(r.known).toBeGreaterThan(5); expect(r.issues.map((i) => i.code)).not.toContain("not_linked");
  });
  it("stops when the site asks it to slow down", async () => {
    const h = await serve({ "/robots.txt": "", "/": page({ body: '<a href="/a">a</a>' }), "/a": { status: 429 } }); const r = await check(h.url); expect(r.stopped).toBe("busy"); expect(r.issues.map((i) => i.code)).not.toContain("broken_links");
  });
  it("says why a site can't be checked", async () => {
    for (const [pages, code] of [[{ "/": page(), "/robots.txt": "User-agent: *\nDisallow: /" }, "site_refused"], [{ "/": { status: 403 } }, "site_refused"], [{ "/": { status: 500 } }, "site_error:500"], [{ "/": { status: 301, location: "https://other.example/" } }, "site_moved:other.example"], [{ "/": { status: 302, location: "/" } }, "site_error:redirects"], [{ "/": { body: "{}", type: "application/xml" } }, "site_not_page"]] as [Record<string, Answer | string>, string][]) {
      const h = await serve(pages); await expect(check(h.url), code).rejects.toThrow(code); server!.close();
    }
    await expect(check("http://127.0.0.1:1")).rejects.toMatchObject({ message: "site_unreachable", retry: true });
  });
});

describe("the brand guide", () => {
  const b = (guide?: object): Business => ({ brand: { name: "Annam", description: "", website: null, tone: "Warm", primary: null, secondary: null, guide: guide as never }, business: { category: "Food", profile: {} }, providers: [] });
  it("tells a writer only what was filled in", () => {
    expect(aboutBrand(b())).toEqual({ name: "Annam", category: "Food", tone_of_voice: "Warm" });
    expect(aboutBrand(b({ sells: "Cakes", audience: "", strengths: "", words_to_use: "", words_to_avoid: "cheap", rules: "" }))).toMatchObject({ what_it_sells: "Cakes", words_never_to_use: "cheap" });
  });
  it("catches a word to avoid, as a whole word, in any case or script", () => {
    const g = b({ words_to_avoid: "cheap, world class\nசிறந்த; " });
    expect(avoided("Cheap cakes", g)).toBe("word to avoid: cheap"); expect(avoided("A world-class cake", g)).toBe("word to avoid: world class"); expect(avoided("சிறந்த கேக்", g)).toBeTruthy(); expect(avoided("Cheaper by the dozen", g)).toBeNull(); expect(avoided("Anything", b())).toBeNull();
  });
});
