/**
 * Layouts as data. Boxes are fractions: decorations of the whole canvas, stacks of the safe area.
 * Sizes are per-mille of the canvas scale, so one layout works from a story to an A3 sheet.
 */
import type { Aspect, Color, Objective, Style, TextLayer } from "./model.ts";

export type Role = "logo" | "eyebrow" | "headline" | "subhead" | "points" | "offer" | "when" | "where" | "cta" | "contact" | "terms" | "rule";
export type Slot = {
  role: Role; size: number; min?: number; lines?: number; gap?: number; color?: Color;
  font?: TextLayer["font"]; weight?: TextLayer["weight"]; caps?: boolean; lineHeight?: number;
  /** pill and button draw a filled shape behind the text; bar draws an accent line beside it. */
  look?: "pill" | "button" | "bar"; fill?: Color;
};
export type Box = [x: number, y: number, w: number, h: number];
export type Stack = { box: Box; align: TextLayer["align"]; valign: TextLayer["valign"]; slots: Slot[];
  /** What the text sits on, when that isn't the background. Unreadable colours are replaced to suit it. */ on?: Color };
export type Decoration =
  | { kind: "rect"; box: Box; fill: Color; opacity?: number; radius?: number; outline?: number; fade?: "up" | "down" | "left" | "right" }
  | { kind: "circle"; at: [x: number, y: number]; r: number; fill: Color; opacity?: number; outline?: number }
  | { kind: "polygon"; points: [number, number][]; fill: Color; opacity?: number }
  | { kind: "photo"; box: Box; radius?: number; anchor?: "center" | "top" };
export type Layout = { background: Color; /** Colour behind the logo when it needs a light plate. */ logoPlate?: boolean; decorations: Decoration[]; stacks: Stack[] };
export type Template = {
  id: string; name: string; styles: Partial<Record<Style, number>>; objectives: Partial<Record<Objective, number>>;
  photo: "required" | "none"; /** Capital-only display type has no equivalent in Indian scripts. */ latinOnly?: boolean; needs?: Role[];
  layouts: Record<Aspect, Layout>;
};

const eyebrow = (o: Partial<Slot> = {}): Slot => ({ role: "eyebrow", size: 27, weight: 700, color: "accent", ...o });
const contact = (o: Partial<Slot> = {}): Slot => ({ role: "contact", size: 26, weight: 500, gap: 20, ...o });
const terms = (o: Partial<Slot> = {}): Slot => ({ role: "terms", size: 19, min: 17, weight: 400, gap: 14, ...o });

// ---------------------------------------------------------------- Spotlight: solid brand colour, one large disc
const spotSlots = (big: number): Slot[] => [
  eyebrow({ look: "pill", fill: "onPrimary", color: "primary" }), { role: "headline", size: big, min: 44, lines: 4, weight: 800, lineHeight: 1.08, gap: 26 },
  { role: "subhead", size: 34, weight: 400, lines: 4, lineHeight: 1.4, gap: 20 }, { role: "points", size: 30, weight: 500, gap: 22 },
  { role: "offer", size: 92, min: 44, weight: 800, color: "onAccent", fill: "accent", look: "pill", gap: 32, lineHeight: 1.1 },
];
const spotFoot: Slot[] = [{ role: "when", size: 30, weight: 700, look: "bar" }, { role: "where", size: 28, weight: 400, look: "bar", gap: 12 }, { role: "cta", size: 32, weight: 700, look: "button", fill: "onPrimary", color: "primary", gap: 26 }, contact(), terms()];
const spot = (o: { top: Box; foot: Box; head: number; circle: [number, number, number]; ring: [number, number, number] }): Layout => ({
  background: "primary", logoPlate: true,
  decorations: [
    { kind: "circle", at: [o.circle[0], o.circle[1]], r: o.circle[2], fill: "accent", opacity: 0.16 },
    { kind: "circle", at: [o.ring[0], o.ring[1]], r: o.ring[2], fill: "accent", outline: 14, opacity: 0.9 },
  ],
  stacks: [{ box: o.top, align: "left", valign: "top", slots: [{ role: "logo", size: 76 }, ...spotSlots(o.head).map((s, i) => (i === 0 ? { ...s, gap: 44 } : s))] }, { box: o.foot, align: "left", valign: "bottom", slots: spotFoot }],
});

// ---------------------------------------------------------------- Banner: condensed capitals, slanted accent band
const bandTop = (big: number): Slot[] => [{ role: "logo", size: 70 }, eyebrow({ gap: 38, color: "primary", caps: true }), { role: "headline", size: big, min: 60, lines: 4, font: "display", weight: 800, caps: true, lineHeight: 1.12, gap: 12, color: "ink" }, { role: "subhead", size: 32, weight: 500, lines: 3, lineHeight: 1.4, gap: 22, color: "ink" }, { role: "points", size: 29, weight: 500, gap: 20, color: "ink" }];
const bandFoot: Slot[] = [{ role: "offer", size: 130, min: 56, font: "display", weight: 800, caps: true, color: "accent", lineHeight: 1.15 }, { role: "when", size: 31, weight: 700, gap: 14 }, { role: "where", size: 28, weight: 400, gap: 8 }, { role: "cta", size: 32, weight: 700, look: "button", fill: "accent", color: "onAccent", gap: 24 }, contact(), terms()];
const band = (o: { cut: [number, number]; top: Box; foot: Box; head: number }): Layout => ({
  background: "paper",
  decorations: [{ kind: "polygon", points: [[0, o.cut[0] - 0.022], [1, o.cut[1] - 0.022], [1, 1], [0, 1]], fill: "accent" }, { kind: "polygon", points: [[0, o.cut[0]], [1, o.cut[1]], [1, 1], [0, 1]], fill: "primary" }],
  stacks: [{ box: o.top, align: "left", valign: "top", slots: bandTop(o.head) }, { box: o.foot, align: "left", valign: "bottom", slots: bandFoot, on: "primary" }],
});

// ---------------------------------------------------------------- Invitation: framed, centred serif
const inviteSlots = (big: number): Slot[] => [
  { role: "logo", size: 78 }, eyebrow({ gap: 40, color: "primary", weight: 500, size: 28 }), { role: "headline", size: big, min: 44, lines: 4, font: "serif", weight: 700, lineHeight: 1.16, gap: 18, color: "ink" },
  { role: "rule", size: 90, gap: 26 }, { role: "subhead", size: 32, weight: 400, lines: 4, lineHeight: 1.5, gap: 26, color: "ink" }, { role: "points", size: 28, weight: 400, gap: 18, color: "ink" },
  { role: "offer", size: 74, min: 40, font: "serif", weight: 700, color: "primary", gap: 26, lineHeight: 1.15 }, { role: "when", size: 32, weight: 700, gap: 28, color: "ink" }, { role: "where", size: 28, weight: 400, gap: 8, color: "ink" },
  { role: "cta", size: 29, weight: 500, look: "button", fill: "primary", color: "onPrimary", gap: 32 }, contact({ color: "ink", gap: 24 }), terms({ color: "ink" }),
];
const invite = (box: Box, big: number, inset: number, ratio: number): Layout => ({
  background: "paper",
  decorations: [
    { kind: "rect", box: [inset, inset * ratio, 1 - 2 * inset, 1 - 2 * inset * ratio], fill: "primary", outline: 3 },
    { kind: "rect", box: [inset * 1.4, inset * 1.4 * ratio, 1 - 2.8 * inset, 1 - 2.8 * inset * ratio], fill: "accent", outline: 1.5 },
  ],
  stacks: [{ box, align: "center", valign: "middle", slots: inviteSlots(big) }],
});

// ---------------------------------------------------------------- Notice: header block above, facts on a card
const noticeHead = (big: number): Slot[] => [{ role: "logo", size: 70 }, eyebrow({ gap: 34 }), { role: "headline", size: big, min: 44, lines: 3, weight: 700, lineHeight: 1.12, gap: 12 }];
const noticeBody: Slot[] = [{ role: "subhead", size: 32, weight: 400, lines: 4, lineHeight: 1.45, color: "ink" }, { role: "points", size: 30, weight: 500, gap: 22, color: "ink" }, { role: "offer", size: 76, min: 40, weight: 800, color: "primary", gap: 24, lineHeight: 1.12 }, { role: "when", size: 31, weight: 700, look: "bar", gap: 26, color: "ink" }, { role: "where", size: 28, weight: 400, look: "bar", gap: 14, color: "ink" }];
const noticeFoot: Slot[] = [{ role: "cta", size: 31, weight: 700, look: "button", fill: "accent", color: "onAccent" }, contact({ color: "ink" }), terms({ color: "ink" })];
const notice = (o: { block: Box; head: Box; body: Box; foot: Box; big: number; dot: [number, number, number] }): Layout => ({
  background: "paper", logoPlate: true,
  decorations: [{ kind: "rect", box: o.block, fill: "primary" }, { kind: "circle", at: [o.dot[0], o.dot[1]], r: o.dot[2], fill: "accent" }],
  stacks: [{ box: o.head, align: "left", valign: "bottom", slots: noticeHead(o.big), on: "primary" }, { box: o.body, align: "left", valign: "top", slots: noticeBody }, { box: o.foot, align: "left", valign: "bottom", slots: noticeFoot }],
});

// ---------------------------------------------------------------- Photo layouts
const coverSlots = (big: number): Slot[] => [
  eyebrow({ look: "pill", fill: "accent", color: "onAccent" }), { role: "headline", size: big, min: 44, lines: 3, weight: 800, lineHeight: 1.1, gap: 22, color: "#ffffff" }, { role: "subhead", size: 31, weight: 400, lines: 3, lineHeight: 1.4, gap: 14, color: "#ffffff" },
  { role: "points", size: 28, weight: 500, gap: 16, color: "#ffffff" }, { role: "offer", size: 84, min: 42, weight: 800, color: "#ffffff", gap: 18, lineHeight: 1.1 }, { role: "when", size: 30, weight: 700, gap: 18, color: "#ffffff" }, { role: "where", size: 27, weight: 400, gap: 6, color: "#ffffff" },
  { role: "cta", size: 31, weight: 700, look: "button", fill: "#ffffff", color: "ink", gap: 26 }, contact({ color: "#ffffff" }), terms({ color: "#ffffff" }),
];
const cover = (box: Box, big: number, side = false): Layout => ({
  background: "ink", logoPlate: true,
  decorations: [{ kind: "photo", box: [0, 0, 1, 1] }, ...(side ? [] : [{ kind: "rect" as const, box: [0, 0, 1, 0.34] as Box, fill: "ink" as const, fade: "up" as const, opacity: 0.75 }]), { kind: "rect", box: side ? [0, 0, 0.9, 1] : [0, 0.08, 1, 0.92], fill: "ink", fade: side ? "left" : "down" }, { kind: "rect", box: side ? [0, 0, 0.72, 1] : [0, 0.26, 1, 0.74], fill: "ink", fade: side ? "left" : "down", opacity: 0.85 }],
  stacks: [...(side ? [] : [{ box: [0, 0, 1, 0.16] as Box, align: "left" as const, valign: "top" as const, slots: [{ role: "logo", size: 76 } as Slot] }]), { box, align: "left", valign: side ? "middle" : "bottom", slots: side ? [{ role: "logo", size: 66 }, ...coverSlots(big).map((s, i) => (i ? s : { ...s, gap: 26 }))] : coverSlots(big) }],
});
const showcaseSlots = (big: number): Slot[] => [
  { role: "logo", size: 66 }, eyebrow({ color: "primary", gap: 26 }), { role: "headline", size: big, min: 42, lines: 3, weight: 700, lineHeight: 1.12, gap: 10, color: "ink" }, { role: "subhead", size: 30, weight: 400, lines: 3, lineHeight: 1.42, gap: 16, color: "ink" }, { role: "points", size: 28, weight: 500, gap: 16, color: "ink" },
  { role: "offer", size: 70, min: 38, weight: 800, color: "onAccent", fill: "accent", look: "pill", gap: 22, lineHeight: 1.1 }, { role: "when", size: 29, weight: 700, gap: 20, color: "ink" }, { role: "where", size: 26, weight: 400, gap: 6, color: "ink" },
  { role: "cta", size: 29, weight: 700, look: "button", fill: "primary", color: "onPrimary", gap: 24 }, contact({ color: "ink" }), terms({ color: "ink" }),
];
const showcase = (photo: Box, box: Box, big: number, disc: [number, number, number]): Layout => ({
  background: "paper", decorations: [{ kind: "circle", at: [disc[0], disc[1]], r: disc[2], fill: "accent" }, { kind: "photo", box: photo, radius: 34 }],
  stacks: [{ box, align: "left", valign: "middle", slots: showcaseSlots(big) }],
});

export const TEMPLATES: readonly Template[] = [
  { id: "spotlight", name: "Spotlight", photo: "none", styles: { bold: 3, clean: 2 }, objectives: { offer: 3, product: 2, awareness: 2, announcement: 2, event: 1 },
    layouts: {
      tall: spot({ top: [0, 0, 1, 0.66], foot: [0, 0.68, 1, 0.32], head: 104, circle: [0.95, 0.72, 0.62], ring: [0.98, 0.1, 0.2] }),
      portrait: spot({ top: [0, 0, 1, 0.68], foot: [0, 0.7, 1, 0.3], head: 92, circle: [0.95, 0.78, 0.58], ring: [0.97, 0.06, 0.2] }),
      square: spot({ top: [0, 0, 1, 0.68], foot: [0, 0.7, 1, 0.3], head: 88, circle: [0.95, 0.84, 0.52], ring: [0.97, 0.06, 0.2] }),
      wide: spot({ top: [0, 0, 0.58, 1], foot: [0.64, 0, 0.36, 1], head: 84, circle: [0.95, 0.7, 0.75], ring: [1, 0, 0.2] }),
    } },
  { id: "banner", name: "Banner", photo: "none", latinOnly: true, styles: { bold: 4 }, objectives: { offer: 3, event: 2, product: 2, hiring: 2, announcement: 1 },
    layouts: {
      tall: band({ cut: [0.54, 0.46], top: [0, 0, 1, 0.45], foot: [0, 0.62, 1, 0.38], head: 160 }), portrait: band({ cut: [0.63, 0.55], top: [0, 0, 1, 0.55], foot: [0, 0.68, 1, 0.32], head: 148 }),
      square: band({ cut: [0.64, 0.56], top: [0, 0, 1, 0.55], foot: [0, 0.665, 1, 0.335], head: 128 }),
      wide: { ...band({ cut: [0, 0], top: [0, 0, 0.56, 1], foot: [0.705, 0, 0.295, 1], head: 116 }), decorations: [{ kind: "polygon", points: [[0.66, 0], [1, 0], [1, 1], [0.58, 1]], fill: "accent" }, { kind: "polygon", points: [[0.675, 0], [1, 0], [1, 1], [0.595, 1]], fill: "primary" }] },
    } },
  { id: "invitation", name: "Invitation", photo: "none", styles: { elegant: 4, clean: 1 }, objectives: { festival: 3, event: 3, announcement: 2, awareness: 1, product: 1 },
    layouts: { tall: invite([0.06, 0, 0.88, 1], 92, 0.035, 0.5625), portrait: invite([0.06, 0.02, 0.88, 0.96], 84, 0.035, 0.8), square: invite([0.08, 0.03, 0.84, 0.94], 78, 0.035, 1), wide: invite([0.14, 0.02, 0.72, 0.96], 70, 0.022, 1.9) } },
  { id: "notice", name: "Notice", photo: "none", styles: { clean: 4, elegant: 1, bold: 1 }, objectives: { hiring: 4, event: 3, announcement: 3, product: 1, offer: 1 },
    layouts: {
      tall: notice({ block: [0, 0, 1, 0.42], head: [0, 0, 1, 0.38], body: [0, 0.45, 1, 0.33], foot: [0, 0.8, 1, 0.2], big: 98, dot: [0.94, 0.03, 0.17] }),
      portrait: notice({ block: [0, 0, 1, 0.42], head: [0, 0, 0.94, 0.38], body: [0, 0.45, 1, 0.33], foot: [0, 0.8, 1, 0.2], big: 86, dot: [0.95, 0.03, 0.16] }),
      square: notice({ block: [0, 0, 1, 0.44], head: [0, 0, 0.92, 0.39], body: [0, 0.48, 1, 0.31], foot: [0, 0.81, 1, 0.19], big: 76, dot: [0.95, 0.03, 0.16] }),
      wide: notice({ block: [0, 0, 0.46, 1], head: [0, 0, 0.42, 1], body: [0.52, 0, 0.48, 0.62], foot: [0.52, 0.66, 0.48, 0.34], big: 76, dot: [0, 0, 0.2] }),
    } },
  { id: "cover", name: "Full photo", photo: "required", styles: { bold: 4, elegant: 2, clean: 2 }, objectives: { product: 3, event: 3, awareness: 3, festival: 2, offer: 2 },
    layouts: { tall: cover([0, 0.34, 1, 0.66], 94), portrait: cover([0, 0.3, 1, 0.7], 82), square: cover([0, 0.24, 1, 0.76], 78), wide: cover([0, 0, 0.56, 1], 76, true) } },
  { id: "showcase", name: "Showcase", photo: "required", styles: { clean: 4, elegant: 3, bold: 2 }, objectives: { product: 4, offer: 3, announcement: 2, hiring: 1, awareness: 2 },
    layouts: {
      tall: showcase([0.075, 0.1, 0.85, 0.31], [0, 0.44, 1, 0.56], 84, [0.94, 0.1, 0.15]), portrait: showcase([0.065, 0.05, 0.87, 0.35], [0, 0.43, 1, 0.57], 72, [0.95, 0.05, 0.14]),
      square: showcase([0.53, 0.065, 0.405, 0.87], [0, 0, 0.5, 1], 60, [0.95, 0.94, 0.13]), wide: showcase([0.56, 0.085, 0.39, 0.83], [0, 0, 0.53, 1], 66, [0.95, 0.93, 0.17]),
    } },
];
