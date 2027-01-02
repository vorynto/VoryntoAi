import { describe, expect, it } from "vitest";
import { links } from "../support";
import { industries } from "./industries";
import { services } from "./services";
import { faqs, legal } from "./site";
import { industryWords, serviceWords, socialLinks, toPairs, wordsFor, wordsPages } from "./words";
describe("words", () => {
  it("shows exactly the original until something is written over it", () => {
    expect(toPairs(wordsFor("faq", undefined).items!)).toEqual(faqs); for (const s of services) expect(serviceWords(s, wordsFor(`service-${s.slug}`, undefined))).toEqual(s); for (const i of industries) expect(industryWords(i, wordsFor(`industry-${i.slug}`, undefined))).toEqual(i); for (const [k, d] of Object.entries(legal)) expect(toPairs(wordsFor(`legal-${k}`, undefined).body!)).toEqual(d.body);
    expect(new Set(wordsPages.map((p) => p.key)).size).toBe(wordsPages.length); for (const p of wordsPages) { expect(p.key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/); for (const b of p.boxes) expect(b.original.length, `${p.key} ${b.key}`).toBeLessThanOrEqual(b.max!); }
  });
  it("uses what was written, box by box", () => { const t = wordsFor("home", { headline: "New", intro: "" }); expect(t.headline).toBe("New"); expect(t.intro).toContain("first creative to final conversion"); });
  it("reads headings, text and links as typed", () => { expect(toPairs("One\r\nline a\r\nline b\r\n\r\n\r\nTwo\r\nx")).toEqual([["One", "line a\nline b"], ["Two", "x"]]); expect(socialLinks("Instagram\nhttps://instagram.com/x\n\nBad\njavascript:alert(1)\n\nAlone")).toEqual([["Instagram", "https://instagram.com/x"]]); });
});
it("links only to our pages and to https addresses", () => {
  expect(links("See [plans](/pricing) or [this](https://example.com/a?b=1).")).toEqual([{ text: "See " }, { text: "plans", href: "/pricing" }, { text: " or " }, { text: "this", href: "https://example.com/a?b=1" }, { text: "." }]);
  for (const t of ["[x](javascript:alert(1))", "[x](//evil.example)", "[x](/\\evil.example)", "[x](http://a.example)", "[x] (/a)", "plain"]) expect(links(t), t).toEqual([{ text: t }]);
});
