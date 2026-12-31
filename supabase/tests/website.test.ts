import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, newUser, one, pool, sql, staff } from "./helpers";
let editor: string, helper: string, stranger: string; const run = randomUUID().slice(0, 8);
beforeAll(async () => { editor = (await staff("content_admin")).id; helper = (await staff("support_executive")).id; stranger = (await newUser()).id; }); afterAll(async () => { await sql("delete from site_docs where slug like $1", [`%${run}%`]); await sql("delete from site_redirects where from_path like $1", [`%${run}%`]); await pool.end(); });
type Text = Record<string, string>;
const save = async (o: { doc?: string; version?: number; kind?: string; slug?: string; text?: Text; user?: string }) => (await as(o.user ?? editor, (q) => q("select admin_save_site_doc($1,$2,$3,$4,$5) id", [o.doc ?? null, o.version ?? 0, o.kind ?? "post", o.slug ?? `a-${run}`, JSON.stringify(o.text ?? { title: "Hello", body: "One" })])))[0]!.id as string;
const publish = (doc: string, version: number, user = editor) => as(user, (q) => q("select admin_publish_site_doc($1,$2)", [doc, version]));
const live = async (slug: string, kind = "post", user: string | null = null, draft = false) => (await as(user, (q) => q("select get_site_doc($1,$2,$3) d", [kind, slug, draft])))[0]!.d;
const site = async (user: string | null = null, draft = false) => (await as(user, (q) => q("select get_site($1) s", [draft])))[0]!.s;
const row = async (id: string) => (await sql("select * from site_docs where id=$1", [id]))[0]!;

describe("posts and pages", () => {
  it("shows visitors only what was published, and staff the draft", async () => {
    const slug = `first-${run}`, id = await save({ slug }); expect(await live(slug)).toBeNull(); expect(await live(slug, "post", editor, true)).toMatchObject({ text: { body: "One" } }); await publish(id, 1); expect(await live(slug)).toMatchObject({ text: { body: "One" } });
    await save({ doc: id, version: 1, slug, text: { title: "Hello", body: "Two" } }); expect((await live(slug)).text.body).toBe("One"); expect((await live(slug, "post", editor, true)).text.body).toBe("Two"); await expect(publish(id, 1)).rejects.toThrow(/EDIT_CONFLICT/); await publish(id, 2); expect((await live(slug)).text.body).toBe("Two");
    expect((await site()).posts.map((p: { slug: string }) => p.slug)).toContain(slug); await as(editor, (q) => q("select admin_unpublish_site_doc($1,2,true)", [id])); expect(await live(slug)).toBeNull(); expect(await live(slug, "post", editor, true)).toBeNull(); expect((await site()).posts.map((p: { slug: string }) => p.slug)).not.toContain(slug);
  });
  it("saving the same thing makes no version, and an old version comes back as a new one", async () => {
    const slug = `history-${run}`, id = await save({ slug }); await save({ doc: id, version: 1, slug, text: { title: " Hello ", body: "One\r", summary: "  " } }); expect((await row(id)).version).toBe(1); await save({ doc: id, version: 1, slug, text: { title: "Hello", body: "Two" } }); await expect(save({ doc: id, version: 1, slug, text: { title: "Hello", body: "Three" } })).rejects.toThrow(/EDIT_CONFLICT/);
    await as(editor, (q) => q("select admin_restore_site_doc($1,2,1)", [id])); expect((await row(id)).version).toBe(3); expect((await live(slug, "post", editor, true)).text.body).toBe("One");
  });
  it("a new address for a live post brings visitors along from the old one", async () => {
    const id = await save({ slug: `old-${run}` }); await publish(id, 1); await save({ doc: id, version: 1, slug: `new-${run}` }); expect((await site()).redirects[`/blog/old-${run}`]).toBe(`/blog/new-${run}`); expect(await live(`new-${run}`)).not.toBeNull();
    await save({ doc: id, version: 1, slug: `old-${run}` }); const r = (await site()).redirects; expect(r[`/blog/old-${run}`]).toBeUndefined(); expect(r[`/blog/new-${run}`]).toBe(`/blog/old-${run}`);
  });
  it("needs a title, a free address, text to publish, and a description for a picture", async () => {
    await expect(save({ text: { body: "x" } })).rejects.toThrow(/SITE_TITLE_REQUIRED/); await expect(save({ slug: "Not good!" })).rejects.toThrow(/INVALID_SITE_ADDRESS/); await expect(save({ kind: "page", slug: "pricing" })).rejects.toThrow(/SITE_ADDRESS_TAKEN/); await expect(save({ text: { title: "x", cover: randomUUID() } })).rejects.toThrow(/INVALID_SITE_TEXT/); await expect(save({ text: { title: 5 } as never })).rejects.toThrow(/INVALID_SITE_TEXT/);
    const id = await save({ slug: `empty-${run}`, text: { title: "x" } }); await expect(save({ slug: `empty-${run}` })).rejects.toThrow(/SITE_ADDRESS_TAKEN/); await expect(publish(id, 1)).rejects.toThrow(/SITE_BODY_REQUIRED/);
    const file = randomUUID(); await as(editor, (q) => q("select admin_add_site_file($1,'a.jpg',10,10,10)", [file])); await save({ doc: id, version: 1, slug: `empty-${run}`, text: { title: "x", body: "y", cover: file } }); await expect(publish(id, 2)).rejects.toThrow(/SITE_ALT_REQUIRED/);
  });
});
it("the words of a built-in page go back to the original when taken down", async () => { const key = `words-${run}`, id = await save({ kind: "words", slug: key, text: { headline: "New", intro: "" } }); expect((await site()).words[key]).toBeUndefined(); await publish(id, 1); expect((await site()).words[key]).toEqual({ version: 1, text: { headline: "New" } }); await as(editor, (q) => q("select admin_unpublish_site_doc($1,1,true)", [id])); expect((await site()).words[key]).toBeUndefined(); expect((await row(id)).archived).toBe(false); });
it("redirects can't loop or leave by a side door", async () => {
  const go = (from: string, to: string) => as(editor, (q) => q("select admin_save_redirect($1,$2)", [from, to])), p = (x: string) => `/${x}-${run}`; await go(`${p("a")}/`, p("b")); await go(p("b"), p("c")); await expect(go(p("c"), p("a"))).rejects.toThrow(/REDIRECT_LOOP/); await expect(go(p("a"), p("a"))).rejects.toThrow(/REDIRECT_LOOP/);
  for (const to of ["//evil.example", "/\\evil.example", "http://x.example", "javascript:alert(1)", "", "x"]) await expect(go(p("d"), to), to).rejects.toThrow(/INVALID_REDIRECT/); for (const from of ["/", "x", "/a b", "/a?b=1"]) await expect(go(from, "/pricing"), from).rejects.toThrow(/INVALID_REDIRECT/);
  await go(p("e"), "https://example.com/x?y=1"); await as(editor, (q) => q("select admin_delete_redirect($1)", [p("e")])); expect((await site()).redirects[p("e")]).toBeUndefined();
});
it("is closed to everyone but website staff", async () => {
  const id = await save({ slug: `closed-${run}` });
  for (const user of [helper, stranger]) { await expect(save({ user, slug: `x-${run}` })).rejects.toThrow(/FORBIDDEN/); await expect(publish(id, 1, user)).rejects.toThrow(/FORBIDDEN/); await expect(site(user, true)).rejects.toThrow(/FORBIDDEN/); await expect(live(`closed-${run}`, "post", user, true)).rejects.toThrow(/FORBIDDEN/); expect(await as(user, (q) => q("select id from site_docs"))).toEqual([]); expect(await as(user, (q) => q("select version from site_doc_versions"))).toEqual([]);
    for (const c of ["admin_unpublish_site_doc($1,1,false)", "admin_restore_site_doc($1,1,1)", "admin_add_site_file($1,'x',1,1,1)", "admin_save_redirect($1,'/')", "admin_delete_redirect($1)"]) await expect(as(user, (q) => q(`select ${c}`, [id])), c).rejects.toThrow(/FORBIDDEN/); }
  await expect(site(null, true)).rejects.toThrow(/FORBIDDEN/); await expect(as(null, (q) => q("select * from site_docs"))).rejects.toThrow(/permission denied/); await expect(as(editor, (q) => q("update site_docs set live_version=1"))).rejects.toThrow(/permission denied/); expect(await one("select count(*) from audit_logs where action='website.saved' and entity_id=$1", [id])).toBe(1);
});
