import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compare, failureWords, ISSUES, pathOf, siteAddress } from "./site-check";
describe("website checks", () => {
  it("has words for everything the worker can report", () => {
    const code = readFileSync(new URL("../../../worker/src/site.ts", import.meta.url), "utf8");
    const found = [...code.matchAll(/(?:add|each)\("([a-z_]+)", "(?:high|medium|low)"/g)].map((m) => m[1]!); expect(found.length).toBeGreaterThan(20); expect(found.toSorted()).toEqual(Object.keys(ISSUES).toSorted());
  });
  it("turns what people type into an address", () => {
    expect(["annam.in", " https://www.Annam.in/menu?x=1 ", "http://annam.in", "ANNAM.IN/", "http://annam.in:8080/a"].map(siteAddress)).toEqual(["https://annam.in", "https://www.annam.in", "http://annam.in", "https://annam.in", "http://annam.in:8080"]);
    for (const bad of ["", "annam", "my shop.in", "javascript://annam.in", "ftp://annam.in", "https://a:b@annam.in", "mailto:x@annam.in"]) expect(siteAddress(bad), bad).toBeNull();
  });
  it("explains failures without codes", () => {
    expect(failureWords("site_moved:shop.example")).toContain("shop.example"); expect(failureWords("site_error:500")).toContain("500"); for (const c of ["site_error:redirects", "internal", null, "worker_lost"]) expect(failureWords(c)).not.toMatch(/_/);
  });
  it("shows readable paths and changes", () => { expect([pathOf("https://a.in/"), pathOf("https://a.in/%E0%AE%95?x=1"), pathOf("https://a.in/%E0")]).toEqual(["Home page", "/க?x=1", "/%E0"]); expect(compare(["a", "b"], ["b", "c"])).toEqual({ added: ["a"], gone: ["c"] }); expect(compare(["a"], null)).toEqual({ added: [], gone: [] }); });
});
