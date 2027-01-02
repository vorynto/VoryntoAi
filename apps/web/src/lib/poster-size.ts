import { customKey } from "@vorynto/poster/model";
/** What people measure in. Print sizes are kept in whole millimetres. */
export const UNITS = {
  px: { name: "Pixels", mm: 0, min: 300, max: 4000 }, mm: { name: "Millimetres", mm: 1, min: 50, max: 3000 }, cm: { name: "Centimetres", mm: 10, min: 5, max: 300 },
  in: { name: "Inches", mm: 25.4, min: 2, max: 118 }, ft: { name: "Feet", mm: 304.8, min: 0.2, max: 9.8 },
} as const;
export function ownSize(width: string, height: string, unit: string): string | null {
  if (!Object.hasOwn(UNITS, unit)) return null; const u = UNITS[unit as keyof typeof UNITS], n = (v: string) => (/^\d{1,4}(\.\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v) * (u.mm || 1)) : NaN);
  return customKey(n(width), n(height), u.mm ? "mm" : "px");
}
export const OWN_SIZE_HELP = "Check the size. Each side must be within the range shown, and the long side can be at most three times the short one.";
