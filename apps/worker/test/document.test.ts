import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { DocumentError, pdfLines, readDocument, toParts } from "../src/document.ts";
import { readApart } from "../src/document-thread.ts";
const O = "application/vnd.openxmlformats-officedocument.", DOCX = `${O}wordprocessingml.document`, XLSX = `${O}spreadsheetml.sheet`;
const text = (s: string) => new TextEncoder().encode(s), zip = (f: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)])));
/** A one-page PDF with a line of large text and a line of small text. */
const pdf = (big: string, small: string) => { const s = `BT /F 24 Tf 50 700 Td (${big}) Tj /F 11 Tf 0 -30 Td (${small}) Tj ET`; return text(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj\n4 0 obj<</Length ${s.length}>>stream\n${s}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`); };
const sheet = (rows: string, cols = "") => `<worksheet>${cols}<sheetData>${rows}</sheetData></worksheet>`;
const book = (o: { sheets: string; files: Record<string, string>; strings?: string; styles?: string }) => zip({ "xl/workbook.xml": `<workbook><sheets>${o.sheets}</sheets></workbook>`, "xl/_rels/workbook.xml.rels": `<Relationships>${Object.keys(o.files).map((f, i) => `<Relationship Id="r${i + 1}" Target="worksheets/${f}.xml"/>`).join("")}</Relationships>`, "xl/sharedStrings.xml": `<sst>${o.strings ?? ""}</sst>`, "xl/styles.xml": o.styles ?? "<styleSheet/>", ...Object.fromEntries(Object.entries(o.files).map(([k, v]) => [`xl/worksheets/${k}.xml`, v])) });

describe("tables", () => {
  it("keeps each price with its name and column", async () => {
    const r = await readDocument(text('\uFEFFSaree prices 2027\nItem,Price,Note\n"Kanchi silk, red",₹12500,"Bridal ""special"""\nCotton,₹950,\n'), "text/csv", "prices.csv");
    expect(r.parts).toEqual([{ kind: "price", title: "prices", body: "Saree prices 2027" }, { kind: "price", title: "prices: Kanchi silk, red to Cotton", body: 'Item: Kanchi silk, red, Price: ₹12500, Note: Bridal "special"\nItem: Cotton, Price: ₹950' }]);
  });
  it("splits a long list, and says when it stopped", async () => {
    const r = await readDocument(text("Item,Price\n" + Array.from({ length: 12_000 }, (_, i) => `Thing number ${i},${i}`).join("\n")), "text/csv", "big.csv"); expect(r.parts).toHaveLength(200); expect(r.notes).toEqual(["long"]); for (const p of r.parts) { expect(p.body.length).toBeLessThanOrEqual(2000); expect(p.title.length).toBeLessThanOrEqual(160); }
  });
  it("reads dates and percentages in Excel, and leaves out what is hidden", async () => {
    const b = book({ sheets: '<sheet name="Rates" r:id="r1"/><sheet name="Margins" state="hidden" r:id="r2"/>', strings: "<si><t>Item</t></si><si><t>Until</t></si><si><t>GST</t></si><si><t>Cost</t></si><si><r><t>Silk </t></r><r><t>&amp; zari</t></r></si>", styles: '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="9"/></cellXfs></styleSheet>',
      files: { one: sheet('<row><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row><row><c r="A2" t="s"><v>4</v></c><c r="B2" s="1" t="n"><v>46418</v></c><c r="C2" s="2"><v>0.05</v></c><c r="D2"><v>777</v></c></row><row hidden="1"><c r="A3" t="inlineStr"><is><t>Secret row</t></is></c></row>', '<cols><col min="4" max="4" hidden="1"/></cols>'), two: sheet('<row><c t="inlineStr"><is><t>Secret sheet</t></is></c></row>') } });
    const r = await readDocument(b, XLSX, "x.xlsx"); expect(r).toEqual({ parts: [{ kind: "other", title: "Rates: Silk & zari", body: "Item: Silk & zari, Until: 31 Jan 2027, GST: 5%" }], notes: ["hidden"] });
  });
});
describe("writing", () => {
  const p = (t: string, style = "") => `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}<w:r><w:t>${t}</w:t></w:r></w:p>`;
  it("puts Word text under its heading, labels tables, and skips deleted words", async () => {
    const cell = (t: string) => `<w:tc>${p(t)}</w:tc>`; const doc = `<w:document><w:body>${p("Can I return it?", "Heading1")}${p("Yes, within 7 days.")}<w:p><w:del><w:r><w:t>Never.</w:t></w:r></w:del></w:p>${p("Repairs", "Heading1")}<w:tbl><w:tr>${cell("Work")}${cell("Price")}</w:tr><w:tr>${cell("Screen")}${cell("Rs. 2,499")}</w:tr></w:tbl></w:body></w:document>`;
    expect((await readDocument(zip({ "word/document.xml": doc }), DOCX, "a.docx")).parts).toEqual([{ kind: "question", title: "Can I return it?", body: "Yes, within 7 days." }, { kind: "price", title: "Repairs", body: "Work: Screen, Price: Rs. 2,499" }]);
  });
  it("breaks long writing into parts that fit", () => { const r = toParts([{ text: "About", heading: true }, { text: "word ".repeat(900) }], "x"); expect(r.parts.length).toBeGreaterThan(3); for (const x of r.parts) { expect(x.title).toBe("About"); expect(x.body.length).toBeLessThanOrEqual(1200); } expect(r.parts.map((x) => x.body).join(" ").match(/word/g)).toHaveLength(900); });
  it("joins lines a PDF broke at the page's edge, and drops what repeats on every page", () => {
    const l = (text: string, size = 10) => ({ text, size }), long = "We deliver to every part of Chennai, Tambaram and Avadi in two days, and", page = (n: number) => [l("Asha Silks"), l(`Topic ${n}`, 16), l(long), l("the charge is small."), l("Saree | ₹950"), l(`Asha Silks, page ${n}`)];
    expect(pdfLines([1, 2, 3, 4].map(page)).slice(0, 4)).toEqual([{ text: "Topic 1", heading: true }, { text: `${long} the charge is small.`, heading: false }, { text: "Saree | ₹950", heading: false }, { text: "Topic 2", heading: true }]);
  });
  it("finds headings in a text file, in Indian languages too", async () => { expect((await readDocument(text("திரும்பப் பெறுதல்\n7 நாட்களுக்குள் திருப்பித் தரலாம்.\n\nHours\nOpen 9 to 9."), "text/plain", "a.txt")).parts.map((x) => [x.title, x.body])).toEqual([["திரும்பப் பெறுதல்", "7 நாட்களுக்குள் திருப்பித் தரலாம்."], ["Hours", "Open 9 to 9."]]); });
});
describe("in its own thread", () => {
  const why = (b: Uint8Array, mime: string) => readApart({ bytes: b, mime, name: "a.pdf" }).then(() => "read", (e: unknown) => (e instanceof DocumentError ? e.message : "crash"));
  it("reads a PDF", async () => { expect(await readApart({ bytes: pdf("Delivery", "We deliver in Chennai within 2 days."), mime: "application/pdf", name: "a.pdf" })).toEqual({ parts: [{ kind: "policy", title: "Delivery", body: "We deliver in Chennai within 2 days." }], notes: [] }); });
  it("says why a file can't be read, and never crashes", async () => {
    expect(await why(pdf(" ", " "), "application/pdf")).toBe("no_text"); expect(await why(text("%PDF-1.7 rubbish"), "application/pdf")).toBe("broken"); expect(await why(text("PK\u0003\u0004rubbish"), DOCX)).toBe("broken"); expect(await why(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), XLSX)).toBe("locked");
    expect(await why(zip({ "word/document.xml": "x".repeat(61 * 1024 * 1024) }), DOCX)).toBe("too_long"); expect(await why(text("\u0081\u0082\u0083\u0084 \u0086\u0087 ".repeat(20)), "text/plain")).toBe("unreadable");
  });
  it("is stopped when it takes too long", async () => { await expect(readApart({ bytes: text("a"), mime: "text/plain", name: "a" }, 0)).rejects.toThrow("too_long"); });
});
