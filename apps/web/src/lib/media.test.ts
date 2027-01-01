import { describe, expect, it } from "vitest";
import { downloadName, looksLike, rightsNote, size, typeOf } from "./media";
import { FOUND, grouped, pagesFor } from "./search";
const bytes = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
describe("media files", () => {
  it("knows a file by its ending", () => { expect([typeOf("Film.MP4")?.mime, typeOf("a.b.m4a")?.kind, typeOf("x.svg"), typeOf("pdf"), typeOf("x.constructor"), typeOf("run.pdf.exe")]).toEqual(["video/mp4", "audio", null, null, null, null]); });
  it("looks inside before believing the name", () => {
    for (const [m, b] of [["application/pdf", "%PDF-1.7"], ["video/mp4", "\0\0\0 ftypisom"], ["video/quicktime", "\0\0\0 ftypqt  "], ["video/webm", "\x1a\x45\xdf\xa3"], ["audio/mpeg", "ID3\x04"], ["audio/mpeg", "\xff\xfb\x90"], ["audio/wav", "RIFF\0\0\0\0WAVE"]] as const) expect(looksLike(m, bytes(b)), m).toBe(true);
    for (const [m, b] of [["application/pdf", "<html>"], ["video/mp4", "MZ\x90"], ["audio/wav", "RIFF\0\0\0\0AVI "], ["audio/mpeg", ""], ["text/html", "<html>"]] as const) expect(looksLike(m, bytes(b)), m).toBe(false);
  });
  it("gives downloads a safe name", () => { expect([downloadName("Shop.png", "image/jpeg"), downloadName('a/b:"c"\r\nX: 1', "application/pdf"), downloadName("தீபாவளி", "video/mp4"), downloadName("...", "image/png")]).toEqual(["Shop.jpg", "a b c X 1.pdf", "தீபாவளி.mp4", "....png"]); });
  it("says when the right to use a file runs out", () => { expect([rightsNote("licensed", "2027-01-01", "2027-01-02")?.late, rightsNote("licensed", "2027-01-02", "2027-01-02")?.late, rightsNote("own", null, "2027-01-02"), rightsNote("own", "2028-01-01", "2027-01-02"), rightsNote("unknown", null, "2027-01-02")?.text]).toEqual([true, false, null, null, "Rights not noted"]); });
  it("shows sizes", () => { expect([size(10), size(300_000), size(5_242_880)]).toEqual(["1 KB", "293 KB", "5.0 MB"]); });
});
describe("search results", () => {
  const row = (kind: string, id = "1") => ({ kind, id, title: `A ${kind}`, detail: "" });
  it("groups them, and leaves out modules the company can’t open", () => { const g = grouped([row("lead"), row("lead", "2"), row("task"), row("unknown"), row("constructor")], "/app/x", (m) => m !== "module.crm"); expect(g).toEqual([{ label: "Tasks", hits: [{ key: "task:1:A task", href: "/app/x/tasks/1", title: "A task", detail: "" }] }]); expect(Object.keys(FOUND)).toHaveLength(15); });
  it("finds menu pages", () => { const p = [{ href: "/b", label: "Subscription and billing" }, { href: "/t", label: "Tasks" }]; expect(pagesFor("billing sub", p).map((h) => h.href)).toEqual(["/b"]); expect(pagesFor(" ", p)).toEqual([]); });
});
