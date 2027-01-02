import { describe, expect, it } from "vitest";
import { amounts, elapsed } from "./strategy";
const c = (...shares: number[]) => shares.map((share) => ({ channel: "x", share, plan: "" }));
describe("strategy", () => {
  it("shares out a budget without losing a paisa", () => { expect(amounts(10_001, c(33, 33, 34))).toEqual([3300, 3300, 3401]); expect(amounts(10_000, c(50, 20))).toEqual([5000, 2000]); expect(amounts(0, c(100))).toEqual([0]); expect(amounts(5, [])).toEqual([]); });
  it("knows how far along it is", () => { expect(elapsed("2027-01-01", "2027-01-10", "2026-12-31")).toBe(0); expect(elapsed("2027-01-01", "2027-01-10", "2027-01-05")).toBe(50); expect(elapsed("2027-01-01", "2027-01-10", "2027-01-10")).toBe(100); expect(elapsed("2027-01-01", "2027-01-10", "2027-02-01")).toBe(100); });
});
