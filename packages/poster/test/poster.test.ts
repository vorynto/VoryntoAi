import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { briefSchema, buildPalette, checkDocument, compose, contrast, documentSchema, exportFile, FORMATS, layoutText, problemWith, rankTemplates, renderSvg, unsupported, useFonts, writeFromBrief, type Brief, type PosterDocument, type TextLayer } from "../src/index.ts";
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
