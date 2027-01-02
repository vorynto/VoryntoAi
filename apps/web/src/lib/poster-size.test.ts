import { expect, it } from "vitest";
import { ownSize, UNITS } from "./poster-size";
it("turns what people type into a size we can make, or says no", () => {
  expect([ownSize("1080", "500", "px"), ownSize("6", "3", "ft"), ownSize("8.5", "11", "in"), ownSize(" 21 ", "29.7", "cm"), ownSize("99", "210", "mm")]).toEqual(["custom_1080x500", "print_1829x914", "print_216x279", "print_210x297", "print_99x210"]);
  for (const [w, h, u] of [["", "500", "px"], ["1080", "200", "px"], ["3000", "500", "px"], ["-5", "5", "cm"], ["1e3", "1000", "px"], ["10", "10", "miles"], ["10", "10", "toString"]] as const) expect(ownSize(w, h, u), `${w} ${h} ${u}`).toBeNull();
  for (const [k, u] of Object.entries(UNITS)) for (const v of [u.min, u.max]) expect(ownSize(String(v), String(v), k), `${v} ${k}`).not.toBeNull(); // the range on the page is the range we accept
});
