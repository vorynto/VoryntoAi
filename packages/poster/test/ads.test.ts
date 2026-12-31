import { describe, expect, it } from "vitest";
import { inventedFact } from "../src/copy.ts";
import { adProblems, assembleAd, cleanKeyword, lines, ownAdWords, readKeyword, type AdBrief } from "../src/ads.ts";
const brief = (o: Partial<AdBrief> = {}): AdBrief => ({ about: "Fresh coffee, roasted weekly. Ground for your filter.", offer: "20% off till Sunday", audience: "", language: "en", ...o });
describe("an ad from the customer's own words", () => {
  it("keeps to Google's limits and prints the offer as typed", () => {
    const c = ownAdWords("google_ads", brief(), "Kaveri Coffee"); expect(c.headlines).toEqual(["20% off till Sunday", "Kaveri Coffee", "Fresh coffee, roasted weekly", "Ground for your filter"]); expect(c.texts).toEqual(["Fresh coffee, roasted weekly.", "Ground for your filter."]);
    const long = ownAdWords("google_ads", brief({ about: "word ".repeat(150).trim(), offer: "Buy two packets of filter coffee and get one packet" }), "A very long brand name that never fits here"); expect(long.headlines).toEqual([]); expect(long.texts[0]).toBe("Buy two packets of filter coffee and get one packet"); expect(long.texts.every((t) => t.length <= 90)).toBe(true);
  });
  it("puts the offer under the text on Meta", () => { expect(ownAdWords("meta_ads", brief(), "Kaveri").texts).toEqual(["Fresh coffee, roasted weekly. Ground for your filter.\n\n20% off till Sunday"]); });
});
it("reads and cleans keywords the way Google writes them", () => {
  expect(["[a b]", '"a b"', "a b"].map(readKeyword)).toEqual([{ text: "a b", match: "Exact" }, { text: "a b", match: "Phrase" }, { text: "a b", match: "Broad" }]);
  expect(["Coffee, Chennai!", "“filter” [beans]", "a b c d e f g h i j k", "!!"].map(cleanKeyword)).toEqual(["coffee chennai", "“filter” beans", "", ""]); expect(lines(" A \n\na\r\nB")).toEqual(["A", "B"]);
});
it("never both uses and avoids the same search", () => { const c = assembleAd("google_ads", brief({ offer: "" }), { headlines: ["A"], texts: ["B"], keywords: ["Coffee", "coffee beans"], negatives: ["coffee"] }); expect(c).toMatchObject({ keywords: ['"coffee beans"'], negatives: ["coffee"] }); });
it("says what is still missing", () => {
  const none = { headlines: [], texts: [], keywords: [], negatives: [] }; expect(adProblems("google_ads", none, "")).toEqual(["Add 3 more headlines.", "Add 2 more descriptions.", "Add one more keyword.", "Add the page the ad opens."]);
  expect(adProblems("google_ads", { ...none, headlines: ["x".repeat(31), "b", "c"], texts: ["a", "b"], keywords: ["k"] }, "https://x.example")).toEqual([`Shorten “${"x".repeat(31)}” to 30 characters.`]); expect(adProblems("meta_ads", { ...none, headlines: ["x".repeat(60)], texts: ["y".repeat(400)] }, "https://x.example")).toEqual([]);
});
it("doesn't let a number change what it means", () => {
  expect(inventedFact("50% off coffee", "₹50 off your first pack")).toMatch(/used differently/); expect(inventedFact("Save ₹20 today", "20% off")).toMatch(/used differently/); expect(inventedFact("२०% की छूट", "₹20 off")).toMatch(/used differently/);
  for (const [text, source] of [["Save ₹1,000", "Rs. 1000 off"], ["20 per cent off", "20% off till Sunday"], ["50 रुपये की छूट", "₹50 off"], ["100 cups, 100% arabica", "100% arabica, 100 cups"]]) expect(inventedFact(text!, source!), text).toBeNull();
});
