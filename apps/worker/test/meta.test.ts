import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { fitPicture, pageKeys, publish, readLead, toLead, type Call, type PostOut } from "../src/meta.ts";

const jpeg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#663311" } }).png().toBuffer();
type Seen = { path: string; token: string; body?: Record<string, string> };
type Answer = { status?: number; json?: unknown; error?: number | null } | null;
/** A stand-in for Meta. Null is silence: nobody knows what happened. */
const meta = (answer: (c: Seen, n: number) => Answer) => { const calls: Seen[] = []; const call: Call = async (path, o) => { const c = { path, ...o }; calls.push(c); const a = path.startsWith("me/accounts") ? { json: { data: [{ id: "111", access_token: "page-key" }] } } : answer(c, calls.length); if (!a) throw new Error("timeout"); return { status: a.status ?? (a.error ? 400 : 200), json: a.json ?? {}, error: a.error ?? null }; }; return { calls, call }; };
const post = (o: Partial<PostOut> = {}): PostOut => ({ id: "d1", token: "t", tenant: "c1", channel: "facebook", page: "111", account: "111", container: null, caption: "Hello", photo: null, document: null, assets: [], ...o });
const go = async (p: PostOut, answer: (c: Seen, n: number) => Answer, size: [number, number] = [1080, 1080], kept = true) => { const m = meta(answer), notes: string[] = [], shared: string[] = [], gone: string[] = []; const r = await publish(p, { call: m.call, keys: pageKeys(m.call, "ours"), load: async () => `data:image/png;base64,${(await jpeg(...size)).toString("base64")}`, share: async (path) => { shared.push(path); return "https://files.test/x.jpg"; }, unshare: async (x) => { gone.push(x); }, note: async (c) => { notes.push(c); return kept; }, pause: 0 }); return { r, calls: m.calls.filter((c) => !c.path.startsWith("me/")), notes, shared, gone }; };

describe("posting to a Facebook Page", () => {
  it("sends words alone, or with a picture, using the Page's own key", async () => {
    const a = await go(post(), () => ({ json: { id: "111_5" } })); expect(a.r).toEqual({ outcome: "posted", url: "https://www.facebook.com/111_5", error: null }); expect(a.calls).toEqual([{ path: "111/feed", token: "page-key", body: { message: "Hello" } }]);
    const b = await go(post({ photo: "p" }), () => ({ json: { id: "9", post_id: "111_6" } })); expect(b.r.url).toBe("https://www.facebook.com/111_6"); expect(b.calls[0]).toMatchObject({ path: "111/photos", body: { url: "https://files.test/x.jpg", message: "Hello" } }); expect(b.gone).toEqual(b.shared);
  });
  it("never takes silence or a server error for a no", async () => { for (const a of [null, { status: 500, error: 1 }, { status: 502, error: -1 }, { json: {} }]) expect((await go(post(), () => a)).r.outcome).toBe("unsure"); });
  it("knows a refusal from being too quick", async () => { expect((await go(post(), () => ({ error: 200 }))).r).toMatchObject({ outcome: "failed", error: "meta:200" }); expect((await go(post(), () => ({ error: 32 }))).r.outcome).toBe("later"); expect((await go(post({ page: "222" }), () => ({}))).r).toMatchObject({ outcome: "failed", error: "not_shared" }); });
});
describe("posting to Instagram", () => {
  const ig = (o: Partial<PostOut> = {}) => post({ channel: "instagram", account: "333", photo: "p", ...o });
  const normal = (c: Seen): Answer => c.path === "333/media" ? { json: { id: "c1" } } : c.path.startsWith("c1?") ? { json: { status_code: "FINISHED" } } : c.path === "333/media_publish" ? { json: { id: "m1" } } : { json: { permalink: "https://www.instagram.com/p/abc/" } };
  it("prepares, remembers, publishes and finds the link", async () => { const a = await go(ig(), normal); expect(a.r).toEqual({ outcome: "posted", url: "https://www.instagram.com/p/abc/", error: null }); expect(a.notes).toEqual(["c1"]); expect(a.calls.map((c) => c.path)).toEqual(["333/media", "c1?fields=status_code", "333/media_publish", "m1?fields=permalink"]); });
  it("asks about the one it prepared instead of making another", async () => {
    const silent = await go(ig(), (c) => c.path === "333/media_publish" ? null : normal(c)); expect(silent.r).toMatchObject({ outcome: "later", error: "unsure" });
    const again = await go(ig({ container: "c1" }), () => ({ json: { status_code: "PUBLISHED" } })); expect(again.r.outcome).toBe("posted"); expect(again.calls).toHaveLength(1);
    const ready = await go(ig({ container: "c1" }), normal); expect(ready.calls.map((c) => c.path)).not.toContain("333/media"); expect(ready.r.outcome).toBe("posted");
    const old = await go(ig({ container: "c0" }), (c) => c.path.startsWith("c0?") ? { json: { status_code: "EXPIRED" } } : normal(c)); expect(old.notes).toEqual(["c1"]); expect(old.r.outcome).toBe("posted");
  });
  it("stops when the post was taken back, and waits for a slow one", async () => { const a = await go(ig(), normal, [1080, 1080], false); expect(a.calls.map((c) => c.path)).toEqual(["333/media"]); expect(a.r.outcome).toBe("later"); const b = await go(ig(), (c) => c.path.startsWith("c1?") ? { json: { status_code: "IN_PROGRESS" } } : normal(c)); expect(b.r).toMatchObject({ outcome: "later", error: "not_ready" }); expect(b.gone).toEqual([]); });
  it("refuses shapes Instagram doesn't take, and trims a hair", async () => {
    for (const s of [[1080, 1920], [1600, 700]] as [number, number][]) expect((await go(ig(), normal, s)).r).toMatchObject({ outcome: "failed", error: "picture_shape" });
    for (const [w, h] of [[1200, 627], [1080, 1350], [2480, 2480], [1080, 1360]] as const) { const m = await sharp(await fitPicture(await jpeg(w, h), "instagram")).metadata(); expect(m.format).toBe("jpeg"); expect(m.width).toBeLessThanOrEqual(1440); const r = m.width / m.height; expect(r).toBeGreaterThanOrEqual(0.799); expect(r).toBeLessThanOrEqual(1.912); }
  });
});
describe("leads from forms", () => {
  const answers = { ad_id: "77", field_data: [{ name: "full_name", values: ["Asha R"] }, { name: "phone_number", values: ["+919840012345"] }, { name: "email", values: ["a@example.test"] }, { name: "which_flat?", values: ["2 BHK", "3 BHK"] }] };
  it("keeps every answer", () => { expect(toLead(answers)).toEqual({ lead: { name: "Asha R", phone: "+919840012345", email: "a@example.test", city: "", interest: "", campaign: "Meta ad 77" }, message: "which flat?: 2 BHK, 3 BHK" }); });
  it("reads one, and knows when to come back", async () => {
    const read = async (a: Answer) => { const m = meta(() => a); return { r: await readLead({ source: "s", lead: "5", token: "t", page: "111" }, { call: m.call, keys: pageKeys(m.call, "ours") }), calls: m.calls }; };
    const a = await read({ json: answers }); expect(a.r).toMatchObject({ outcome: "read", lead: { name: "Asha R" } }); expect(a.calls[1]).toMatchObject({ path: "5?fields=field_data,ad_id", token: "page-key" }); expect((await read(null)).r.outcome).toBe("later"); expect((await read({ error: 100 })).r).toMatchObject({ outcome: "failed", error: "meta:100" }); expect((await read({ status: 500, error: 2 })).r.outcome).toBe("later");
  });
});
