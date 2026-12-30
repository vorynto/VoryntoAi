import { expect, it } from "vitest";
import { ELSEWHERE, STEP_KINDS } from "@vorynto/poster/plan";
import { isStale, pointer } from "./command";
const feature = (release_status: string, has_access = true) => () => ({ name: "This module", release_status, has_access });
it("explains everything a plan can leave out, and links only to what exists", () => {
  for (const k of [...ELSEWHERE, ...Object.keys(STEP_KINDS)]) for (const f of [feature("in_development"), feature("beta"), feature("beta", false), () => undefined]) expect(pointer(k, f)?.text, k).toMatch(/\.$/);
  expect(pointer("video", feature("in_development"))).toEqual({ text: "Making videos isn’t ready in Vorynto AI yet. You can plan a poster instead." });
  expect(pointer("report", feature("beta"))).toMatchObject({ module: "analytics", link: "Open This module" }); expect(pointer("poster", feature("beta", false))).toMatchObject({ text: expect.stringContaining("isn’t in your plan"), link: "See This module" });
  expect(pointer("poster", feature("beta"))).toEqual({ text: expect.stringContaining("permission") }); expect(pointer("nonsense", feature("beta"))).toBeNull();
});
it("marks a fact nobody has checked for six months", () => {
  const now = Date.parse("2027-01-01T00:00:00Z"); expect([isStale("2026-10-01T00:00:00Z", now), isStale("2026-05-01T00:00:00Z", now)]).toEqual([false, true]);
});
