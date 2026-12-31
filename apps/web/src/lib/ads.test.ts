import { expect, it } from "vitest";
import { adDays, adviceText, editorRows, trackedLink } from "./ads";
import { approvalModule } from "./notices";
it("counts both ends of a plan", () => { expect([adDays("2027-01-01", "2027-01-01"), adDays("2027-02-27", "2027-03-01")]).toEqual([1, 3]); });
it("marks the link without losing what is on it", () => {
  expect(trackedLink("https://x.example/p?size=1#form", "google_ads", "Diwali sale")).toBe("https://x.example/p?size=1&utm_source=google_ads&utm_campaign=Diwali+sale#form"); expect(trackedLink("https://x.example/?utm_campaign=mine", "meta_ads", "Other")).toBe("https://x.example/?utm_campaign=mine&utm_source=meta_ads"); expect(trackedLink("", "meta_ads", "x")).toBe("");
});
it("has words for every kind of advice the database gives", () => {
  for (const code of ["past_end", "stale", "over_total", "early", "fast", "slow", "nothing", "dear", "cheap", "clicks_only", "tired"]) { const t = adviceText({ code, level: "info", day: "2027-01-01", days: 3, spend: 100, planned: 100, per_day: 100, target: 100, cost: 100, results: 1, clicks: 1, now: 1, before: 2 }, "google_ads")!; expect(t.text, code).not.toMatch(/NaN|undefined|Invalid/); }
  expect(adviceText({ code: "new_one", level: "info" }, "meta_ads")).toBeNull();
});
it("makes a paused campaign for Google Ads Editor", () => {
  const [head, campaign, , ...rest] = editorRows({ name: "Coffee", daily_budget_minor: 50050, from_day: "2027-01-01", to_day: "2027-01-31", url: "https://x.example" }, { headlines: ["A", "B", "C"], texts: ["D", "E"], keywords: ["[one]", '"two words"'], negatives: ["jobs"] }, "2027-01-10"); const at = (r: string[], h: string) => r[head!.indexOf(h)];
  expect(["Campaign status", "Campaign daily budget", "Start date", "End date"].map((h) => at(campaign!, h))).toEqual(["Paused", "500.50", "2027-01-10", "2027-01-31"]); expect(rest.map((r) => [at(r, "Keyword"), at(r, "Criterion type")])).toEqual([["one", "Exact"], ["two words", "Phrase"], ["jobs", "Campaign negative"], ["", ""]]);
  expect([at(rest[3]!, "Ad type"), at(rest[3]!, "Headline 3"), at(rest[3]!, "Description 2"), at(rest[3]!, "Final URL")]).toEqual(["Responsive search ad", "C", "E", "https://x.example"]);
});
it("sends each approval to its own module", () => { expect(["design", "post", "meta_ad", "google_ad", "video"].map(approvalModule)).toEqual(["poster_design", "social", "meta_ads", "google_ads", "video_studio"]); });
