import { expect, it } from "vitest";
import { blocks, conversation, findArticles, replyDue, tooSlow, type Article } from "./support";
it("turns an article’s plain text into blocks, and never into markup", () => {
  expect(blocks("Hello\nthere\r\n\r\n## Steps\n1. One\n2. Two\n\n- a\n- b\n\n<script>x</script>\n\n## End")).toEqual([
    { type: "text", text: "Hello\nthere" }, { type: "heading", text: "Steps" }, { type: "steps", items: ["One", "Two"] }, { type: "bullets", items: ["a", "b"] }, { type: "text", text: "<script>x</script>" }, { type: "heading", text: "End" }]);
  expect(blocks("  \n\n ")).toEqual([]); expect(blocks("- a\nnot a list")).toEqual([{ type: "text", text: "- a\nnot a list" }]);
});
it("finds articles that contain every word, titles first", () => {
  const a = (slug: string, title: string, body: string): Article => ({ slug, title, body, summary: "", section: "guides", updated_at: "" });
  const all = [a("one", "Plan posts", "Then make a poster."), a("two", "Make a poster", "Brief first."), a("ta", "விலைப்பட்டியல்", "")];
  expect(findArticles(all, "Poster make!").map((x) => x.slug)).toEqual(["two", "one"]); expect(findArticles(all, "poster refund")).toEqual([]); expect(findArticles(all, " ? ")).toEqual([]); expect(findArticles(all, "விலைப்பட்டியல்").map((x) => x.slug)).toEqual(["ta"]);
});
it("says how long is left to reply", () => {
  const now = Date.parse("2027-01-01T00:00:00Z"), at = (min: number) => replyDue(new Date(now + min * 60_000).toISOString(), now);
  expect([at(30), at(120), at(-90), at(-4320)]).toEqual([{ text: "Reply within 30 min", late: false }, { text: "Reply within 2 h", late: false }, { text: "Late by 2 h", late: true }, { text: "Late by 3 days", late: true }]); expect(replyDue(null)).toBeNull();
});
it("puts a conversation in order from any question in it", () => {
  const q = (id: string, follows: string | null) => ({ id, follows, created_at: "" }), all = [q("c", "b"), q("x", null), q("b", "a"), q("a", null)];
  for (const id of ["a", "b", "c"]) expect(conversation(all, id).map((x) => x.id)).toEqual(["a", "b", "c"]); expect(conversation(all, "gone")).toEqual([]);
  expect(tooSlow(new Date(0).toISOString(), 44_000)).toBe(false); expect(tooSlow(new Date(0).toISOString(), 46_000)).toBe(true);
});
