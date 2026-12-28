import { describe, expect, it } from "vitest";
import { documentSchema, type PosterDocument, type TextLayer } from "@vorynto/poster/model";
import { add, bounds, duplicate, items, members, move, remove, reorder, resize, snap } from "./edit";
const doc: PosterDocument = documentSchema.parse({
  v: 1, template: "t", width: 1000, height: 1000, palette: { primary: "#111111", accent: "#222222", ink: "#000000", paper: "#ffffff", onPrimary: "#ffffff", onAccent: "#ffffff" }, background: "paper",
  layers: [
    { id: "bg", name: "Decoration", type: "shape", shape: "rect", fill: "accent", x: 0, y: 0, w: 1000, h: 500 },
    { id: "fill", group: "g", name: "Button", type: "shape", shape: "rect", fill: "primary", radius: 30, x: 100, y: 100, w: 200, h: 60 },
    { id: "label", group: "g", name: "Call to action", type: "text", role: "cta", text: "Buy", font: "sans", weight: 700, size: 30, color: "onPrimary", align: "center", valign: "middle", lineHeight: 1.2, x: 120, y: 110, w: 160, h: 40 },
  ],
});
const get = (d: PosterDocument, id: string) => d.layers.find((l) => l.id === id)!;
describe("editing a poster", () => {
  it("treats a button and its label as one item", () => {
    expect(items(doc).map((i) => i.name)).toEqual(["Decoration", "Call to action"]);
    const m = move(doc, "label", 10, -5); expect(get(m, "fill")).toMatchObject({ x: 110, y: 95 }); expect(get(m, "label")).toMatchObject({ x: 130, y: 105 }); expect(get(m, "bg")).toEqual(get(doc, "bg"));
    expect(remove(doc, "label").layers.map((l) => l.id)).toEqual(["bg"]);
  });
  it("scales type from the corner and leaves it alone from the side", () => {
    const big = resize(doc, "label", "se", 260, 0); expect((get(big, "label") as TextLayer).size).toBe(60); expect(bounds(members(big, "label"))).toEqual({ x: 100, y: 100, w: 400, h: 120 });
    const wide = resize(doc, "label", "e", 100, 0); expect(get(wide, "label")).toMatchObject({ w: 260, size: 30 }); expect(get(wide, "fill").w).toBe(300);
  });
  it("never shrinks something out of existence or past what can be saved", () => {
    for (const h of ["e", "s", "se"] as const) expect(documentSchema.safeParse(resize(doc, "label", h, -5000, -5000)).success).toBe(true);
    expect(remove({ ...doc, layers: [doc.layers[0]!] }, "bg").layers).toHaveLength(1);
  });
  it("copies with new ids and keeps the copy grouped", () => {
    const c = duplicate(doc, "label"); expect(new Set(c.d.layers.map((l) => l.id)).size).toBe(5); expect(members(c.d, c.id)).toHaveLength(2); expect(members(doc, "label")).toHaveLength(2);
    expect(documentSchema.safeParse(duplicate(c.d, c.id).d).success).toBe(true);
  });
  it("moves whole items through the stack", () => {
    expect(reorder(doc, "label", -1).layers.map((l) => l.id)).toEqual(["fill", "label", "bg"]); expect(reorder(doc, "label", 1)).toBe(doc);
  });
  it("adds things that can be saved, and snaps to the middle", () => {
    for (const w of [{ type: "text" }, { type: "shape" }, { type: "image", asset: { id: "11111111-1111-4111-8111-111111111111", width: 300, height: 200 } }] as const) expect(documentSchema.safeParse(add(doc, w).d).success).toBe(true);
    expect(snap(doc, { x: 404, y: 300, w: 200, h: 10 }, 10)).toMatchObject({ dx: -4, guideX: 500, dy: 0, guideY: null });
  });
});
