import { describe, expect, it } from "vitest";
import { buttonHref, fullNumber, inkOn, PAGE_SLUG, pageColor, starter, TEMPLATES, toAddress, verdict } from "./landing";
describe("landing pages", () => {
  it("makes a tidy address from a name", () => {
    expect(toAddress("Diwali Offer, Chennai!")).toBe("diwali-offer-chennai"); expect(toAddress("  Café 50% -- off ")).toBe("cafe-50-off"); expect(toAddress("தீபாவளி")).toBe("");
    expect(PAGE_SLUG.test(toAddress("x".repeat(59) + " y"))).toBe(true); for (const bad of ["ab", "a--b", "-abc", "abc-", "a/b", "ABC"]) expect(PAGE_SLUG.test(bad), bad).toBe(false);
  });
  it("only makes links that are safe to press", () => {
    expect(buttonHref({ action: "link", target: "javascript:alert(1)" })).toBeNull(); expect(buttonHref({ action: "link", target: "https://a.example/x" })).toBe("https://a.example/x");
    expect(buttonHref({ action: "whatsapp", target: "098400 12345" })).toBe("https://wa.me/919840012345"); expect(buttonHref({ action: "call", target: "+65 9123 4567" })).toBe("tel:+6591234567"); expect(buttonHref({ action: "call", target: "" })).toBeNull(); expect(buttonHref({ action: "none", target: "x" })).toBeNull(); expect(buttonHref({ action: "form", target: "" })).toBe("#enquiry");
    for (const v of ["9840012345", "+91 98400 12345", "0091 9840012345", "919840012345"]) expect(fullNumber(v), v).toBe("919840012345");
  });
  it("keeps text readable on any brand colour", () => {
    expect(inkOn("#0f3d56")).toBe("#ffffff"); expect(inkOn("#ffe066")).toBe("#0f1216"); expect(inkOn("#ffffff")).toBe("#0f1216"); expect(pageColor("", "#112233")).toBe("#112233"); expect(pageColor("red", null)).toBe("#0f3d56");
  });
  it("starting points state no facts, and never point at a form they lack", () => {
    for (const t of TEMPLATES) { const s = starter(t.key, null).sections; expect(s[0]!.type).toBe("hero"); expect(s.every((x) => !x.text && !x.items.length && !x.target)).toBe(true); if (s.some((x) => x.action === "form")) expect(s.filter((x) => x.type === "form")).toHaveLength(1); }
  });
  it("names a winner only when chance is unlikely", () => {
    const side = (views: number, enquiries: number, clicks = 0) => ({ views, enquiries, clicks }); const v = (a: [number, number], b: [number, number], days = 10) => verdict(side(...a), side(...b), days, "enquiries").leader;
    expect(v([1000, 20], [1000, 50])).toBe("b"); expect(v([1000, 50], [1000, 20])).toBe("a"); expect(v([1000, 20], [1000, 25])).toBeNull(); expect(v([1000, 20], [1000, 50], 3)).toBeNull(); expect(v([50, 1], [50, 20])).toBeNull(); expect(v([200, 0], [200, 7])).toBeNull(); expect(v([0, 0], [0, 0])).toBeNull();
    expect(verdict(side(500, 0, 10), side(500, 0, 60), 8, "clicks")).toMatchObject({ leader: "b", text: expect.stringContaining("button presses") });
  });
});
