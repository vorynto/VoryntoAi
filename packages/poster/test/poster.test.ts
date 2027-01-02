import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { briefSchema, buildPalette, checkDocument, compose, contrast, documentSchema, exportFile, format, FORMATS, layoutText, problemWith, rankTemplates, renderSvg, resizePoster, unsupported, useFonts, writeFromBrief, type Brief, type PosterDocument, type TextLayer } from "../src/index.ts";
import { TEMPLATES } from "../src/templates.ts";

beforeAll(() => useFonts(fileURLToPath(new URL("../fonts", import.meta.url))));
const photo = { id: "11111111-1111-4111-8111-111111111111", width: 1500, height: 1000 };
const tile = (await sharp({ create: { width: 60, height: 40, channels: 3, background: "#d8b48a" } }).png().toBuffer()).toString("base64");
const image = () => `data:image/png;base64,${tile}`;
const brief = (b: Partial<Record<keyof Brief, unknown>>) => briefSchema.parse({ message: "Fresh filter coffee, all day", objective: "awareness", style: "clean", language: "en", ...b });
const make = (b: Brief, o: { format?: string; template?: string; primary?: string; secondary?: string } = {}) =>
  compose({ brief: b, copy: writeFromBrief(b), format: o.format ?? "instagram_square", template: o.template ?? "spotlight", brand: { name: "Lakshmi Silks", primary: o.primary ?? "#7a1f3d", secondary: o.secondary ?? "#e0a030" }, logo: null, photo });
const full = brief({
  message: "Our biggest festive sale of the year. Handwoven Kanchipuram silk sarees for weddings.", headline: "The Grand Silk Festival", objective: "offer", style: "bold", offer: "₹1,499 onwards",
  when: "10 – 24 October, 10 am to 9 pm", where: "Lakshmi Silks, T. Nagar, Chennai", phone: "+91 98400 12345", website: "lakshmisilks.in", terms: "On selected items. Terms apply.",
});
const texts = (d: PosterDocument) => d.layers.filter((l): l is TextLayer => l.type === "text");

describe("layouts", () => {
  const serious = async (d: PosterDocument) => (await checkDocument(d, image)).filter((i) => i.kind !== "small").map((i) => `${i.kind}: ${i.name}`);
  for (const f of FORMATS.filter((x) => x.key !== "a3")) it(`every layout is readable and nothing collides at ${f.name}`, async () => {
    for (const t of TEMPLATES) for (const [primary, secondary] of [["#7a1f3d", "#e0a030"], ["#f5c518", "#222222"], ["#0a7d5a", "#0a7d6a"], ["#ffffff", "#ffffff"]])
      expect(await serious(make(full, { format: f.key, template: t.id, primary, secondary })), `${t.id} ${primary}`).toEqual([]);
  }, 30_000);

  for (const key of ["custom_1080x360", "custom_400x1200", "custom_300x300", "custom_1500x500", "custom_4000x1400", "custom_820x312", "print_85x55", "print_210x99", "print_1829x914", "print_610x1829"]) it(`every layout works at a size someone typed: ${key}`, async () => {
    for (const t of TEMPLATES) expect(await serious(make(full, { format: key, template: t.id })), t.id).toEqual([]);
  }, 30_000);
  it("accepts sensible sizes only, and keeps print the right size on paper", async () => {
    for (const k of ["custom_200x500", "custom_1000x3100", "custom_5000x5000", "print_10x10", "custom_0500x500", "custom_1080x", "print_9999x9999"]) expect(format(k), k).toBeUndefined();
    expect(format("print_1829x914")).toMatchObject({ print: true, dpi: 68 }); const d = make(full, { format: "print_148x210" }); expect(d.dpi).toBe(300); expect([d.width, d.height]).toEqual([1748, 2480]);
    const meta = await sharp(await exportFile(d, image, "png")).metadata(); expect(Math.round(meta.density!)).toBe(300);
  });

  it("prints every fact exactly as typed, in every layout", () => {
    for (const t of TEMPLATES) {
      const all = texts(make(full, { template: t.id })).map((l) => l.text).join("\n");
      for (const fact of [full.headline, full.offer, full.when, full.where, full.phone, full.website, full.terms]) expect(all, t.id).toContain(fact);
    }
  });

  it("offers photo layouts only with a photo, and capital-only type only in English", () => {
    expect(rankTemplates(full, { hasPhoto: false }).every((t) => t.photo === "none")).toBe(true);
    expect(rankTemplates({ ...full, language: "ta" }, { hasPhoto: true }).some((t) => t.latinOnly)).toBe(false);
    expect(rankTemplates({ ...full, objective: "festival", style: "elegant" }, { hasPhoto: false })[0]!.id).toBe("invitation");
  });

  it("picks readable text colours for any pair of brand colours", () => {
    for (const p of ["#000000", "#ffffff", "#ffe600", "#808080", "#0000ff", "#e11d48"]) for (const s of ["#000000", "#ffffff", "#ffe600", "#808080", null]) {
      const c = buildPalette(p, s);
      expect(contrast(c.onPrimary, c.primary), `${p} ${s}`).toBeGreaterThan(3.5); expect(contrast(c.onAccent, c.accent), `${p} ${s}`).toBeGreaterThan(3.5); expect(contrast(c.ink, c.paper)).toBeGreaterThan(7);
    }
  });
});

describe("text", () => {
  it("draws every supported script and the rupee sign", () => {
    for (const s of ["₹1,499 – 50% off!", "दीपावली की शुभकामनाएँ", "தீபாவளி வாழ்த்துக்கள்", "దీపావళి శుభాకాంక్షలు", "ದೀಪಾವಳಿ ಶುಭಾಶಯಗಳು", "ദീപാവലി ആശംസകൾ", "দীপাবলির শুভেচ্ছা", "દિવાળીની શુભકામનાઓ"])
      for (const font of ["sans", "serif", "display"] as const) expect(unsupported(s, { font, weight: 700 }), s).toEqual([]);
    expect(unsupported("Sale 🎉", { font: "sans", weight: 400 })).toEqual(["🎉"]);
  });
  it("shrinks long text to fit, and says so when it can't", async () => {
    const d = make(brief({})); const h = texts(d).find((l) => l.role === "headline")!;
    expect(layoutText({ ...h, text: `${h.text} and into the evening` }).overflow).toBe(false);
    h.text = "word ".repeat(80).trim();
    expect((await checkDocument(d, image)).map((i) => i.kind)).toContain("overflow");
  });
  it("text from a document can never become markup", () => {
    const d = make(brief({ message: `<script>alert(1)</script> "&'` }));
    expect(renderSvg(d, () => `x" onload="alert(1)`)).not.toMatch(/<script|" onload="/);
    expect(documentSchema.safeParse({ ...d, background: `red"/><script>` }).success).toBe(false);
    expect(documentSchema.safeParse({ ...d, layers: [{ ...d.layers[0], id: `a"b` }] }).success).toBe(false);
  });
});

describe("copy", () => {
  const ok = { eyebrow: "Festive sale", headline: "Silk for every celebration", subhead: "Handwoven in Kanchipuram.", points: [], cta: "Visit us" };
  it("uses the customer's own words when there is no model", () => {
    expect(writeFromBrief(brief({ message: "Fresh filter coffee, all day. Open from sunrise." }))).toMatchObject({ headline: "Fresh filter coffee, all day", subhead: "Open from sunrise." });
    expect(writeFromBrief(brief({ message: "தீபாவளி சிறப்பு தள்ளுபடி", language: "ta" }))).toMatchObject({ eyebrow: "", cta: "" });
  });
  it("rejects invented numbers, claims and links from a model", () => {
    const src = JSON.stringify(full);
    expect(problemWith(ok, src)).toBeNull();
    expect(problemWith({ ...ok, subhead: "From ₹1499 only" }, src)).toBeNull();
    expect(problemWith({ ...ok, headline: "Flat 70% off" }, src)).toMatch(/number/);
    expect(problemWith({ ...ok, subhead: "Guaranteed lowest price in town" }, src)).toMatch(/claim/);
    expect(problemWith({ ...ok, cta: "www.evil.example" }, src)).toMatch(/link/);
    expect(problemWith({ ...ok, headline: "x".repeat(200) }, src)).toMatch(/long/);
  });
});

it("exports every file type at the right size", async () => {
  const d = make(full, { format: "a4" });
  for (const t of ["png", "jpeg", "webp"] as const) { const m = await sharp(await exportFile(d, image, t)).metadata(); expect([m.width, m.height, m.density ?? 300]).toEqual([2480, 3508, 300]); }
  const pdf = Buffer.from(await exportFile(d, image, "pdf")).toString("latin1");
  expect(pdf.startsWith("%PDF")).toBe(true);
  const { PDFDocument } = await import("pdf-lib"); const page = (await PDFDocument.load(Buffer.from(pdf, "latin1"))).getPage(0);
  expect([Math.round(page.getWidth()), Math.round(page.getHeight())]).toEqual([595, 842]);
}, 30_000);

describe("the same poster in another size", () => {
  const words = (d: PosterDocument) => texts(d).map((l) => `${l.role}: ${l.text.replace(/\s*\n\s*|\s+\|\s+/g, " ")}`).sort();
  const edit = (d: PosterDocument, role: string, p: Partial<TextLayer>): PosterDocument => ({ ...d, layers: d.layers.map((l) => (l.type === "text" && l.role === role ? { ...l, ...p } : l)) });
  const serious = async (d: PosterDocument) => (await checkDocument(d, image)).filter((i) => i.kind !== "small").map((i) => `${i.kind}: ${i.name}`);

  it("gives exactly what the layout would have drawn for that size", () => {
    for (const t of TEMPLATES) for (const from of ["instagram_square", "facebook_post"]) expect(words(resizePoster(make(full, { format: from, template: t.id }), "instagram_story")), t.id).toEqual(words(make(full, { format: "instagram_story", template: t.id })));
    expect(resizePoster(make(full), "instagram_square")).toEqual(make(full));
  });
  it("is readable in every size", async () => {
    for (const t of TEMPLATES) { const d = make(full, { template: t.id }); for (const f of FORMATS.filter((x) => x.key !== "a3")) { const r = resizePoster(d, f.key); expect([r.width, r.height]).toEqual([f.width, f.height]); expect(await serious(r), `${t.id} ${f.key}`).toEqual([]); } }
  }, 60_000);
  it("keeps what a person changed, and leaves out what they removed", () => {
    let d = edit(make(full), "headline", { text: "Silk week", color: "#ff0000", font: "serif" }); d = edit(d, "terms", { hidden: true }); d = { ...d, layers: d.layers.filter((l) => !(l.type === "text" && l.role === "where")) };
    d = { ...d, layers: d.layers.map((l) => (l.type === "shape" && l.name === "Offer background" ? { ...l, fill: "#00ff00" } : l)) };
    const r = resizePoster(d, "instagram_story"), head = texts(r).find((l) => l.role === "headline")!;
    expect(head).toMatchObject({ text: "Silk week", color: "#ff0000", font: "serif" }); expect(texts(r).some((l) => l.role === "terms" || l.role === "where")).toBe(false);
    expect(r.layers.find((l) => l.name === "Offer background")).toMatchObject({ fill: "#00ff00" });
  });
  it("carries added things, inside the edges", () => {
    const d = make(full); const sticker = (x: number, y: number) => ({ id: "new-90", name: "Text", type: "text" as const, role: "custom", text: "New!", font: "sans" as const, weight: 700 as const, size: 54, color: "ink" as const, align: "left" as const, valign: "middle" as const, lineHeight: 1.3, x, y, w: 400, h: 90 });
    for (const f of FORMATS) for (const [x, y] of [[0, 0], [680, 990], [340, 500]]) {
      const l = resizePoster({ ...d, layers: [...d.layers, sticker(x!, y!)] }, f.key).layers.find((q) => q.id === "new-90")!;
      expect(l.x).toBeGreaterThanOrEqual(0); expect(l.y).toBeGreaterThanOrEqual(0); expect(l.x + l.w).toBeLessThanOrEqual(f.width + 1); expect(l.y + l.h).toBeLessThanOrEqual(f.height + 1);
    }
  });
});
