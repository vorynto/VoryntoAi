import { expect, it } from "vitest";
import { contrast } from "@vorynto/poster";
import { shades } from "./look";
it("keeps any colour readable on dark and light screens, and leaves good ones alone", () => {
  for (const c of ["#000000", "#ffffff", "#ffff00", "#0a1f44", "#7a0019", "#00ff00", "#808080", "#0000ff"]) { const s = shades(c); expect(contrast(s.dark, "#04231f"), c).toBeGreaterThanOrEqual(4.5); expect(contrast(s.dark, "#10212d"), c).toBeGreaterThanOrEqual(4.5); expect(contrast(s.light, "#ffffff"), c).toBeGreaterThanOrEqual(4.5); }
  expect(shades("#0a6b5e").light).toBe("#0a6b5e"); expect(shades("#ffcc00").dark).toBe("#ffcc00");
});
