import { describe, expect, it } from "vitest";
import { monthByRules } from "../src/index.ts";
const days = ["2027-01-04", "2027-01-06", "2027-01-08", "2027-01-11", "2027-01-13", "2027-01-15"];
describe("a month without AI", () => {
  it("puts the team's events just before they happen, then the company's own words, and never repeats", () => {
    const m = monthByRules({ about: "New filter coffee is here. Try it at the shop.", days, calendar: [{ title: "Pongal", from: "2027-01-14", to: "2027-01-17" }, { title: "Shop birthday", from: "2027-01-08", to: "2027-01-08" }], recent: ["We roast every morning."] }, { sells: "Coffee beans and powder", strengths: "We roast every morning.", facts: [{ title: "Returns", body: "Within 7 days" }] });
    expect(m.map((p) => p.title)).toEqual(["New filter coffee is here.", "Try it at the shop.", "Shop birthday", "Coffee beans and powder", "Pongal", "Returns"]); expect(m[4]!.objective).toBe("festival"); expect(m[5]!.message).toBe("Returns: Within 7 days");
  });
  it("leaves days empty instead of inventing something", () => { const m = monthByRules({ about: "New filter coffee", days, calendar: [], recent: [] }, { facts: [] }); expect(m.map((p) => Boolean(p.message))).toEqual([true, false, false, false, false, false]); });
  it("uses an event that has already begun, and ignores one outside the plan", () => { const m = monthByRules({ about: "New filter coffee", days, calendar: [{ title: "Winter sale", from: "2026-12-20", to: "2027-01-05" }, { title: "Later thing", from: "2027-03-01", to: "2027-03-01" }], recent: [] }, { facts: [] }); expect(m[0]!.title).toBe("Winter sale"); expect(m.some((p) => p.title === "Later thing")).toBe(false); });
});
