import { describe, expect, it } from "vitest";
import { autoError, autoState } from "./social";
describe("automatic posting, in words", () => {
  const on = { kind: "meta", is_on: true, on_since: "2027-01-01T00:00:00Z" }, d = { status: "pending", state: "idle", send_at: null, error: null }, due = { scheduled_at: "2027-01-02T00:00:00Z" };
  it("says what happens next", () => {
    expect(autoState(d, due, undefined)).toBeNull(); expect(autoState({ ...d, status: "posted" }, due, on)).toBeNull(); expect(autoState(d, due, on)!.label).toBe("Goes out by itself"); expect(autoState(d, { scheduled_at: "2026-12-31T00:00:00Z" }, on)!.label).toBe("To do"); expect(autoState(d, { scheduled_at: null }, on)).toMatchObject({ label: "To do", again: true });
    expect(autoState(d, due, { ...on, is_on: false })).toBeNull(); expect(autoState({ ...d, state: "held" }, due, on)!.label).toBe("To do"); expect(autoState({ ...d, state: "practised" }, due, { ...on, kind: "practice" })!.text).toContain("Nothing was published"); expect(autoState({ ...d, state: "unsure" }, due, on)!.text).toContain("Look at your page first"); expect(autoState({ ...d, state: "failed", error: "picture_shape" }, due, undefined)).toMatchObject({ again: false });
  });
  it("has words for every reason", () => { for (const c of ["picture_shape", "late", "meta:190", "meta:99999", "http:400", null]) expect(autoError(c)).toMatch(/^[A-Z].*\.$/); });
});
