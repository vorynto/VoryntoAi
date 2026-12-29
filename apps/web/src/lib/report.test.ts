import { describe, expect, it } from "vitest";
import { axisTop, buckets, change, costPerLead, daysBetween, period, presets, reportRows, salesPerRupee, addDays, type Report, type Totals } from "./report";
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => ({ day: addDays(from, i), leads: 1 }));
describe("report", () => {
  it("offers whole periods and falls back to 30 days", () => {
    const p = presets("2027-03-05"); expect(p.map((x) => [x.from, x.to])).toEqual([["2027-02-27", "2027-03-05"], ["2027-02-04", "2027-03-05"], ["2026-12-06", "2027-03-05"], ["2027-03-01", "2027-03-05"], ["2027-02-01", "2027-02-28"]]);
    expect(period(undefined, undefined, "2027-03-05")).toEqual({ from: "2027-02-04", to: "2027-03-05", wrong: false });
    for (const [a, b] of [["2027-03-04", "2027-03-01"], ["2027-03-01", "2027-03-06"], ["2025-01-01", "2027-01-01"], ["2027-02-30", "2027-03-01"], ["x", ""]]) expect(period(a, b, "2027-03-05").wrong, `${a} ${b}`).toBe(true);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(3);
  });
  it("groups days without losing any leads", () => {
    for (const n of [1, 31, 32, 90, 184, 185, 366]) { const b = buckets(days("2026-01-10", n)); expect(b.reduce((a, x) => a + x.leads, 0)).toBe(n); expect(b.length).toBeLessThanOrEqual(31); expect(b.at(-1)!.to).toBe(addDays("2026-01-10", n - 1)); }
    expect(buckets(days("2026-01-10", 200))[0]).toEqual({ from: "2026-01-10", to: "2026-01-31", leads: 22 });
  });
  it("keeps the axis even and above the tallest bar", () => { for (const m of [0, 1, 2, 3, 9, 10, 11, 20, 47, 99, 100, 101, 850, 12345]) { const t = axisTop(m); expect(t, String(m)).toBeGreaterThanOrEqual(m); expect(t % 2).toBe(0); expect(t).toBeLessThanOrEqual(Math.max(2, m * 2.5)); } });
  it("never divides by nothing", () => {
    expect([change(5, 0), change(0, 0), change(10, 8), change(4, 8), change(1000, 999)]).toEqual(["None before", "Same as before", "Up 25%", "Down 50%", "Up less than 1%"]);
    expect([costPerLead(0, 5), costPerLead(500, 0), costPerLead(1000, 3)]).toEqual([null, null, 333]); expect([salesPerRupee(0, 5), salesPerRupee(5, 0), salesPerRupee(320, 100), salesPerRupee(5000, 100)]).toEqual([null, null, "3.2", "50"]);
  });
  it("leaves unknown figures empty in the file instead of zero", () => {
    const t: Totals = { leads: 2, won: 0, won_value: 0, won_without_value: 0, spend: 0, spend_entries: 0, spend_estimated: false, views: 0, clicks: 0, enquiries: 0, posts: 0, posters: 0 };
    const r: Report = { from: "2026-11-01", to: "2026-11-30", previous_from: "2026-10-02", previous_to: "2026-10-31", made_at: "", now: t, before: t, days: [], channels: [{ key: "phone", leads: 2, won: 0, won_value: 0, spend: 0, estimated: false }], campaigns: [], pages: [], posts: [], people: null, latest: { leads: null, pages: null, posts: null, spend: null } };
    const rows = reportRows(r, { company: "C", brand: "B" }); expect(rows).toContainEqual(["Advertising spend in rupees", null, null, "Not entered"]); expect(rows).toContainEqual(["Phone call", 2, 0, "0", null, "", "Not entered"]); expect(rows.some((x) => x[0] === "Person")).toBe(false);
  });
});
