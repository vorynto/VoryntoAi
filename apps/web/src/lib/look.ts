import type { CSSProperties } from "react";
import { contrast, luminance } from "@vorynto/poster";
/** A company's own branding, shown to its team in place of ours. */
export type Look = { name: string; colour: string; logo: string | null };
const mix = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;
/** The colour moved only as far as needed: bright enough for the dark screens, dark enough for the light ones. */
export function shades(colour: string): { dark: string; light: string } {
  let dark = colour, light = colour; for (let t = 0.05; luminance(dark) < 0.27 && t <= 1; t += 0.05) dark = mix(colour, "#ffffff", t); for (let t = 0.05; contrast(light, "#ffffff") < 4.8 && t <= 1; t += 0.05) light = mix(colour, "#000000", t); return { dark, light };
}
export const lookStyle = (colour: string) => { const s = shades(colour); return { "--custom": s.dark, "--custom-deep": s.light } as CSSProperties; };
