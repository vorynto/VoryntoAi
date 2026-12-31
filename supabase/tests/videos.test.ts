import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";
beforeAll(async () => { await sql("delete from ai_jobs"); await sql("update ai_providers set is_enabled=true, model='m' where key='local'"); });
afterAll(async () => { await sql("update ai_providers set is_enabled=false where key='local'"); await pool.end(); });

const scene = (o: object = {}) => ({ id: "s1", media: null, start: 0, sound: false, seconds: 4, heading: "Fresh coffee", text: "", say: "", look: "lower", move: "in", ...o });
const doc = (o: object = {}) => ({ v: 1, scenes: [scene()], end: null, logo: true, join: "fade", subtitles: false, music: null, level: 60, voice: null, ...o });
type S = { user: string; tenant: string; brand: string }; type Save = { video?: string; expected?: string; document?: unknown; write?: boolean; key?: string; brief?: object; user?: string; shape?: string };
const save = async (s: S, o: Save = {}) => (await as(o.user ?? s.user, (q) => q("select save_video($1,$2,$3,$4,'Coffee reel',$5,$6,$7,$8,$9) id", [s.tenant, o.video ?? null, o.expected ?? null, s.brand, o.shape ?? "tall", JSON.stringify(o.brief ?? { about: "Our fresh coffee" }), JSON.stringify(o.document ?? doc()), o.write ?? false, o.key ?? randomUUID()])))[0]!.id as string;
const row = async (id: string) => (await sql("select * from videos where id=$1", [id]))[0]!; const render = async (id: string) => (await sql("select * from video_renders where id=$1", [id]))[0]!;
const make = async (s: S, v: string, user = s.user) => (await as(user, async (q) => q("select make_video($1,$2) id", [v, (await row(v)).revision])))[0]!.id as string;
const claim = async (entity: string) => { await sql("update ai_jobs set status='cancelled' where status in ('queued','running') and entity_id<>$1", [entity]); return (await one("select claim_ai_job('test',60)")) as Row; };
const finish = async (r: string, bytes = 3 * 1048576, notes: string[] = []) => { const j = await claim(r); return one("select complete_video_render($1,$2,$3,'hash',4,$4)", [j.id, j.token, bytes, notes]); };
const made = async (s: S, v: string) => { const r = await make(s, v); expect(await finish(r)).toBe(true); return r; };
const submit = async (s: S, v: string, r: string) => (await as(s.user, (q) => q("select submit_video($1,$2,'') id", [v, r])))[0]!.id as string;
const decide = (s: S, a: string, yes = true, note = "Fine") => as(s.user, (q) => q("select decide_approval($1,$2,$3)", [a, yes, note]));
const get = (user: string, v: string, what = "video") => as(user, async (q) => (await q("select export_video($1,$2) x", [v, what]))[0]!.x as Row);
const used = async (s: S, k: string) => { const f = await feature(s.tenant, k); return { consumed: f.consumed, reserved: f.reserved }; };
async function setup(plan = "growth"): Promise<S> { const c = await company(plan); return { user: c.owner.id, tenant: c.tenant, brand: await addBrand(c.owner.id, c.tenant) }; }
const file = async (s: S, kind: string, brand = s.brand) => { const id = await one("insert into brand_assets (tenant_id,brand_id,kind,name,mime,bytes,width,height,status) values ($1,$2,$3,'f',$4,10,$5,$5,'ready') returning id", [s.tenant, brand, kind, { photo: "image/png", video: "video/mp4", audio: "audio/mpeg", document: "application/pdf" }[kind], kind === "photo" ? 10 : null]) as string; await sql("update brand_assets set status='ready' where id=$1", [id]); return id; };

describe("a video", () => {
  it("goes from draft to made to approved, and only then can be downloaded", async () => {
    const s = await setup(), key = randomUUID(), v = await save(s, { key }); expect(await save(s, { key })).toBe(v); await expect(get(s.user, v)).rejects.toThrow(/NOT_APPROVED/);
    const r = await made(s, v); expect(await render(r)).toMatchObject({ status: "ready", bytes: 3 * 1048576, storage_path: `${s.tenant}/${s.brand}/${r}` }); await expect(get(s.user, v)).rejects.toThrow(/NOT_APPROVED/);
    const a = await submit(s, v, r); expect((await row(v)).status).toBe("in_review"); await decide(s, a); expect(await row(v)).toMatchObject({ status: "approved", approved_render_id: r }); expect(await get(s.user, v)).toMatchObject({ name: "Coffee reel", path: `${s.tenant}/${s.brand}/${r}` }); await expect(get(s.user, v, "raw")).rejects.toThrow(/INVALID_FILE_TYPE/);
    expect((await sql("select action from audit_logs where tenant_id=$1 and entity_type='video'", [s.tenant])).map((x) => x.action)).toEqual(expect.arrayContaining(["video.created", "video.making", "video.made", "video.submitted", "video.approved", "video.exported"]));
  });
  it("loses its approval when it changes, and a pending one is withdrawn", async () => {
    const s = await setup(), v = await save(s), r = await made(s, v), a = await submit(s, v, r); await save(s, { video: v, expected: (await row(v)).revision }); expect(await one("select status from approvals where id=$1", [a])).not.toBe("pending"); await expect(submit(s, v, r)).rejects.toThrow(/VIDEO_NOT_MADE/);
    const r2 = await made(s, v); await decide(s, await submit(s, v, r2)); await save(s, { video: v, expected: (await row(v)).revision }); expect(await row(v)).toMatchObject({ status: "draft", approved_render_id: null }); await expect(get(s.user, v)).rejects.toThrow(/NOT_APPROVED/);
  });
  it("sent back with a reason can be changed and made again", async () => { const s = await setup(), v = await save(s), r = await made(s, v), a = await submit(s, v, r); await expect(decide(s, a, false, "")).rejects.toThrow(/REASON_REQUIRED/); await decide(s, a, false, "Too fast"); expect((await row(v)).status).toBe("changes_requested"); await save(s, { video: v, expected: (await row(v)).revision }); await made(s, v); });
  it("isn't overwritten by someone with an older copy", async () => { const s = await setup(), v = await save(s), old = (await row(v)).revision; await save(s, { video: v, expected: old }); await expect(save(s, { video: v, expected: old })).rejects.toThrow(/EDIT_CONFLICT/); await expect(as(s.user, (q) => q("select make_video($1,$2)", [v, old]))).rejects.toThrow(/EDIT_CONFLICT/); });
});

describe("what a video may hold", () => {
  it.each([["no scenes", { scenes: [] }], ["13 scenes", { scenes: Array.from({ length: 13 }, () => scene()) }], ["a long heading", { scenes: [scene({ heading: "x".repeat(81) })] }], ["a one second scene", { scenes: [scene({ seconds: 1 })] }], ["an unknown setting", { extra: 1 }], ["a link for a picture", { scenes: [scene({ media: "https://x" })] }], ["an unknown join", { join: "spin" }], ["loud music", { level: 500 }], ["no closing card setting", { end: undefined }]])("refuses %s", async (_, o) => { const s = await setup(); await expect(save(s, { document: doc(o) })).rejects.toThrow(/INVALID_VIDEO/); });
  it("only takes this brand's own files, of the right kind", async () => {
    const s = await setup(), other = await addBrand(s.user, s.tenant), [photo, sound, pdf, theirs] = await Promise.all([file(s, "photo"), file(s, "audio"), file(s, "document"), file(s, "photo", other)]);
    const v = await save(s, { document: doc({ scenes: [scene({ media: photo })], music: sound }) }); expect((await row(v)).asset_ids.sort()).toEqual([photo, sound].sort());
    for (const o of [{ scenes: [scene({ media: sound })] }, { music: photo }, { scenes: [scene({ media: pdf })] }, { scenes: [scene({ media: theirs })] }, { voice: randomUUID() }]) await expect(save(s, { document: doc(o) })).rejects.toThrow(/INVALID_VIDEO_FILE/);
    for (const x of [photo, sound]) await expect(as(s.user, (q) => q("delete from brand_assets where id=$1", [x]))).rejects.toThrow(/ASSET_IN_USE/);
  });
  it("can't be made while empty or longer than a minute", async () => { const s = await setup(); await expect(make(s, await save(s, { document: doc({ scenes: [scene(), scene({ heading: " " })] }) }))).rejects.toThrow(/VIDEO_EMPTY_SCENE:2/); await expect(make(s, await save(s, { document: doc({ scenes: Array.from({ length: 5 }, () => scene({ seconds: 15 })) }) }))).rejects.toThrow(/VIDEO_TOO_LONG/); });
});

describe("what it uses from the plan", () => {
  it("counts a video once, and a minute each time it's made", async () => {
    const s = await setup(), v = await save(s), r = await make(s, v); expect(await used(s, "video_generations")).toEqual({ consumed: 0, reserved: 1 }); await expect(make(s, v)).rejects.toThrow(/VIDEO_ALREADY_MADE/); await finish(r); expect(await used(s, "video_generations")).toEqual({ consumed: 1, reserved: 0 }); await expect(make(s, v)).rejects.toThrow(/VIDEO_ALREADY_MADE/);
    await save(s, { video: v, expected: (await row(v)).revision }); await made(s, v); expect(await used(s, "video_generations")).toEqual({ consumed: 1, reserved: 0 }); expect(await used(s, "video_render_minutes")).toEqual({ consumed: 2, reserved: 0 }); expect((await render(r)).status).toBe("removed");
  });
  it.each(["cancelled", "failed"])("gives everything back when it's %s", async (how) => {
    const s = await setup(), v = await save(s), r = await make(s, v); if (how === "cancelled") await as(s.user, (q) => q("select cancel_video_work($1)", [v])); else { const j = await claim(r); await one("select fail_ai_job($1,$2,'bad_media',false)", [j.id, j.token]); }
    expect(await render(r)).toMatchObject({ status: how, failure: how === "failed" ? "bad_media" : "cancelled" }); for (const k of ["video_generations", "video_render_minutes"]) expect(await used(s, k)).toEqual({ consumed: 0, reserved: 0 }); expect((await row(v)).status).toBe("draft"); await made(s, v);
  });
  it("ignores a worker that lost its turn", async () => { const s = await setup(), v = await save(s), r = await make(s, v), j = await claim(r); expect(await one("select complete_video_render($1,gen_random_uuid(),10,'h',4,'{}')", [j.id])).toBe(false); expect((await render(r)).status).toBe("making"); });
  it("stops at the plan's limit", async () => { const s = await setup(), v = await save(s), f = await feature(s.tenant, "video_render_minutes"); await one("select reserve_usage($1,'video_render_minutes',$2,'fill',600)", [s.tenant, f.limit_value]); await expect(make(s, v)).rejects.toThrow(/LIMIT_REACHED:video_render_minutes/); expect(await used(s, "video_generations")).toEqual({ consumed: 0, reserved: 0 }); });
  it("counts finished files as storage, and gives it back when archived", async () => {
    const s = await setup(), before = (await feature(s.tenant, "storage_mb")).consumed, v = await save(s), r = await made(s, v); expect((await feature(s.tenant, "storage_mb")).consumed).toBe(before + 3); await as(s.user, (q) => q("select archive_video($1)", [v]));
    expect((await feature(s.tenant, "storage_mb")).consumed).toBe(before); expect(await render(r)).toMatchObject({ status: "removed", file_gone: false }); await expect(save(s, { video: v, expected: (await row(v)).revision })).rejects.toThrow(/VIDEO_CLOSED/);
  });
});

describe("the AI script", () => {
  it("replaces the words and uses one credit", async () => {
    const s = await setup(), photo = await file(s, "photo"), v = await save(s, { write: true }); expect((await row(v)).status).toBe("writing"); await expect(make(s, v)).rejects.toThrow(/VIDEO_CLOSED/); const j = await claim(v); expect(j).toMatchObject({ kind: "video.write", input: { brief: { about: "Our fresh coffee" } } });
    expect(await one("select complete_video_script($1,$2,$3,'local')", [j.id, j.token, JSON.stringify(doc({ scenes: [scene({ media: photo, heading: "Written" }), scene({ media: randomUUID() })] }))])).toBe(true); expect(await row(v)).toMatchObject({ status: "draft", made_with: "local", asset_ids: [photo], document: { scenes: [{ heading: "Written" }, { media: null }] } }); expect(await used(s, "ai_credits")).toEqual({ consumed: 1, reserved: 0 });
  });
  it.each(["none", "cancelled"])("costs nothing and keeps the customer's words when it's %s", async (how) => {
    const s = await setup(), v = await save(s, { write: true }); if (how === "cancelled") await as(s.user, (q) => q("select cancel_video_work($1)", [v])); else { const j = await claim(v); await one("select complete_video_script($1,$2,'{}','rules')", [j.id, j.token]); }
    expect(await row(v)).toMatchObject({ status: "draft", document: { scenes: [{ heading: "Fresh coffee" }] } }); expect(await used(s, "ai_credits")).toEqual({ consumed: 0, reserved: 0 });
  });
});

describe("who can do what", () => {
  it("lets a viewer watch, but not change, make or approve", async () => {
    const s = await setup(), v = await save(s), viewer = (await addMember(s.tenant, s.user, "viewer")).id; expect(await as(viewer, (q) => q("select id from videos"))).toHaveLength(1);
    for (const c of [() => save(s, { user: viewer }), () => make(s, v, viewer), () => as(viewer, (q) => q("select archive_video($1)", [v]))]) await expect(c()).rejects.toThrow(/FORBIDDEN/); await expect(as(viewer, (q) => q("update videos set status='approved'"))).rejects.toThrow(/permission denied/);
  });
  it("gives a render job its files and where to put the result", async () => { const s = await setup(), photo = await file(s, "photo"), sound = await file(s, "audio"), v = await save(s, { document: doc({ scenes: [scene({ media: photo })], music: sound }) }), r = await make(s, v), j = await claim(r); expect(j).toMatchObject({ kind: "video.render", save_to: `${s.tenant}/${s.brand}/${r}`, input: { shape: "tall" } }); expect((j.media as Row[]).map((m) => m.id).sort()).toEqual([photo, sound].sort()); });
  it("makes one video at a time on each worker", async () => { const s = await setup(), [a, b] = [await save(s), await save(s)]; await sql("update ai_jobs set status='cancelled' where status in ('queued','running')"); await sql("delete from ai_workers"); await sql("select ai_worker_heartbeat('one','{}')"); await make(s, a); await make(s, b); expect(((await one("select claim_ai_job('one',60)")) as Row).kind).toBe("video.render"); expect(await one("select claim_ai_job('one',60)")).toBeNull(); await sql("select ai_worker_heartbeat('two','{}')"); expect(((await one("select claim_ai_job('two',60)")) as Row).kind).toBe("video.render"); });
});
