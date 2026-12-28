import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, order, pool, sql, staff, type Row } from "./helpers";

afterAll(() => pool.end());
beforeAll(async () => { await sql("delete from ai_jobs"); });

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
type Ask = { post?: string | null; brief?: object; channels?: string[]; captions?: object | null; design?: string | null; asset?: string | null; at?: string | null; key?: string };
const request = (user: string, tenant: string, brand: string, o: Ask = {}) => as(user, (q) => q("select request_post($1,$2,$3,'Diwali sale',$4,$5,$6,$7,$8,$9,$10) id",
  [tenant, brand, o.post ?? null, JSON.stringify(o.brief ?? { message: "Festival offer on sarees" }), o.channels ?? ["facebook", "x"], o.captions ? JSON.stringify(o.captions) : null, o.design ?? null, o.asset ?? null, o.at ?? null, o.key ?? randomUUID()])).then((r) => r[0]!.id as string);
const own = { facebook: "Our festive sale is on.", x: "Festive sale" };
const post = async (id: string) => (await sql("select * from social_posts where id=$1", [id]))[0]!;
const claim = async () => (await one("select claim_ai_job('test', 60)")) as Row | null;
const quota = async (t: string, k = "scheduled_posts") => { const f = await feature(t, k); return [f.consumed, f.reserved]; };
async function desk(plan = "growth") { const c = await company(plan); return { ...c, brand: await addBrand(c.owner.id, c.tenant), user: c.owner.id }; }
const submit = async (user: string, id: string) => (await as(user, async (q) => q("select submit_post($1,$2,'') id", [id, (await post(id)).current_version_id])))[0]!.id as string;
const decide = (user: string, approval: string, yes = true, note = "") => as(user, (q) => q("select decide_approval($1,$2,$3)", [approval, yes, note]));
const deliver = (user: string, id: string, channel: string, status = "posted", url: string | null = null) => as(user, (q) => q("select record_delivery($1,$2,$3,$4)", [id, channel, status, url]));
const save = async (user: string, id: string, captions: object, o: { expected?: string; design?: string; asset?: string } = {}) =>
  as(user, async (q) => q("select save_post($1,$2,'New title',$3,$4,$5)", [id, o.expected ?? (await post(id)).current_version_id, JSON.stringify(captions), o.design ?? null, o.asset ?? null]));
async function approved(o: Ask = {}) { const s = await desk(); const id = await request(s.user, s.tenant, s.brand, { captions: own, ...o }); await decide(s.user, await submit(s.user, id)); return { ...s, id }; }

describe("writing", () => {
  it("AI writing holds one credit, uses it when a model wrote the post, and returns it when none did", async () => {
    const s = await desk(); const key = randomUUID(); const id = await request(s.user, s.tenant, s.brand, { key });
    expect(await request(s.user, s.tenant, s.brand, { key })).toBe(id);
    expect(await quota(s.tenant, "ai_credits")).toEqual([0, 1]); expect((await post(id)).status).toBe("generating");
    let j = (await claim())!;
    expect(j).toMatchObject({ kind: "post.write", channels: [{ key: "facebook", max: 5000 }, { key: "x", max: 4000 }] });
    const complete = (made: string) => one("select complete_post_job($1,$2,$3,$4)", [j.id, j.token, JSON.stringify(own), made]);
    expect(await complete("local")).toBe(true); expect(await complete("local")).toBe(false);
    expect(await quota(s.tenant, "ai_credits")).toEqual([1, 0]); expect((await post(id)).status).toBe("draft");
    await request(s.user, s.tenant, s.brand); j = (await claim())!; expect(await complete("rules")).toBe(true);
    expect(await quota(s.tenant, "ai_credits")).toEqual([1, 0]); expect(await quota(s.tenant)).toEqual([0, 0]);
  });
  it("a post job can't be finished as a poster, or the other way round", async () => {
    const s = await desk(); await request(s.user, s.tenant, s.brand); const j = (await claim())!;
    await expect(one("select complete_poster_job($1,$2,$3)", [j.id, j.token, JSON.stringify([{ name: "A", made_with: "rules", document: {} }])])).rejects.toThrow();
    expect(await one("select status from ai_jobs where id=$1", [j.id])).toBe("running");
    await sql("delete from ai_jobs where id=$1", [j.id]);
  });
  it("cancelling and failing return the credit, and a rewrite that fails keeps the old post", async () => {
    const s = await desk(); const id = await request(s.user, s.tenant, s.brand);
    await as(s.user, (q) => q("select cancel_post($1)", [id])); expect(await post(id)).toMatchObject({ status: "cancelled" });
    const kept = await request(s.user, s.tenant, s.brand, { captions: own }); const before = (await post(kept)).current_version_id;
    await request(s.user, s.tenant, s.brand, { post: kept }); const j = (await claim())!;
    expect(await one("select fail_ai_job($1,$2,'internal',false)", [j.id, j.token])).toBe("failed");
    expect(await post(kept)).toMatchObject({ status: "draft", failure: "internal", current_version_id: before });
    expect(await quota(s.tenant, "ai_credits")).toEqual([0, 0]);
  });
  it("refuses unknown channels, empty requests, and roles that can't write", async () => {
    const s = await desk(); const viewer = await addMember(s.tenant, s.user, "viewer");
    await expect(request(s.user, s.tenant, s.brand, { channels: ["orkut"] })).rejects.toThrow(/INVALID_POST/);
    await expect(request(s.user, s.tenant, s.brand, { channels: ["x", "x"] })).rejects.toThrow(/INVALID_POST/);
    await expect(request(s.user, s.tenant, s.brand, { channels: [] })).rejects.toThrow(/CHANNEL_REQUIRED/);
    await expect(request(s.user, s.tenant, s.brand, { brief: { message: "hi" } })).rejects.toThrow(/INVALID_POST_BRIEF/);
    await expect(request(s.user, s.tenant, s.brand, { captions: { x: 5 } })).rejects.toThrow(/INVALID_POST/);
    await expect(request(viewer.id, s.tenant, s.brand)).rejects.toThrow(/FORBIDDEN/);
    const id = await request(s.user, s.tenant, s.brand, { captions: own }); expect(await as(viewer.id, (q) => q("select id from social_posts where id=$1", [id]))).toHaveLength(1);
  });
});

describe("scheduling", () => {
  it("counts a post once, however often it is moved, and enforces the plan limit", async () => {
    const s = await desk(); const admin = await staff();
    await as(admin.id, (q) => q("select admin_set_override($1,'scheduled_posts',true,false,1,null,'Testing the limit')", [s.tenant]));
    const id = await request(s.user, s.tenant, s.brand, { captions: own, at: inHours(5) }); const plan = (at: string | null, p = id) => as(s.user, (q) => q("select schedule_post($1,$2)", [p, at]));
    await plan(inHours(6)); await plan(null); await plan(inHours(7)); expect(await quota(s.tenant)).toEqual([1, 0]);
    await expect(plan(inHours(-2))).rejects.toThrow(/INVALID_POST_TIME/); await expect(plan(inHours(24 * 400))).rejects.toThrow(/INVALID_POST_TIME/);
    const second = await request(s.user, s.tenant, s.brand, { captions: own }); await expect(plan(inHours(5), second)).rejects.toThrow(/LIMIT_REACHED:scheduled_posts/);
    // Leaving the date off is not a way round the limit.
    await decide(s.user, await submit(s.user, second)); await expect(deliver(s.user, second, "x")).rejects.toThrow(/LIMIT_REACHED:scheduled_posts/);
    await expect(request(s.user, s.tenant, s.brand, { captions: own, at: inHours(5) })).rejects.toThrow(/LIMIT_REACHED/); expect(await one("select count(*) from social_posts where tenant_id=$1", [s.tenant])).toBe(2);
  });
  it("reminds the scheduler once when an approved post is due, and again only if it is moved", async () => {
    const s = await approved({ at: inHours(1) }); const draft = await request(s.user, s.tenant, s.brand, { captions: own, at: inHours(1) });
    const mails = () => one("select count(*) from email_outbox where template='post_due' and recipient=$1", [s.owner.email]);
    await one("select run_post_reminders()"); expect(await mails()).toBe(0);
    await sql("update social_posts set scheduled_at = now() - interval '1 minute' where id = any($1)", [[s.id, draft]]);
    await Promise.all([one("select run_post_reminders()"), one("select run_post_reminders()")]); expect(await mails()).toBe(1);
    await as(s.user, (q) => q("select schedule_post($1,$2)", [s.id, inHours(2)])); await sql("update social_posts set scheduled_at = now() - interval '2 minutes' where id=$1", [s.id]);
    await one("select run_post_reminders()"); expect(await mails()).toBe(2);
  });
});

describe("approval and posting", () => {
  it("checks each channel's rules before asking for approval", async () => {
    const s = await desk();
    const insta = await request(s.user, s.tenant, s.brand, { captions: { instagram: "Hello" }, channels: ["instagram"] }); await expect(submit(s.user, insta)).rejects.toThrow(/MEDIA_REQUIRED:Instagram/);
    const long = await request(s.user, s.tenant, s.brand, { captions: { whatsapp: "a".repeat(701) }, channels: ["whatsapp"] }); await expect(submit(s.user, long)).rejects.toThrow(/CAPTION_TOO_LONG:WhatsApp/);
    const empty = await request(s.user, s.tenant, s.brand, { captions: { facebook: " " }, channels: ["facebook"] }); await expect(submit(s.user, empty)).rejects.toThrow(/CAPTION_REQUIRED:Facebook/);
  });
  it("only an approved poster can be attached, and the post keeps that version", async () => {
    const s = await desk(); const v = async (d: string, n: number) => (await one("insert into design_versions (tenant_id,design_id,number,document) values ($1,$2,$3,$4) returning id", [s.tenant, d, n, JSON.stringify({ n })])) as string;
    const d = await one("insert into designs (tenant_id,brand_id,name,format,brief,status) values ($1,$2,'P','instagram_square','{}','draft') returning id", [s.tenant, s.brand]); const v1 = await v(d, 1);
    await expect(request(s.user, s.tenant, s.brand, { captions: own, design: d })).rejects.toThrow(/POSTER_NOT_APPROVED/); await expect(request(s.user, s.tenant, s.brand, { design: d })).rejects.toThrow(/POSTER_NOT_APPROVED/);
    await sql("update designs set current_version_id=$2, approved_version_id=$2, status='approved' where id=$1", [d, v1]);
    const id = await request(s.user, s.tenant, s.brand, { captions: { instagram: "Hi" }, channels: ["instagram"], design: d });
    await sql("update designs set approved_version_id=$2 where id=$1", [d, await v(d, 2)]);
    const picture = () => as(s.user, (q) => q("select export_post_picture($1) r", [id])).then((r) => r[0]!.r); await expect(picture()).rejects.toThrow(/POST_NOT_APPROVED/);
    await decide(s.user, await submit(s.user, id)); expect(await picture()).toMatchObject({ document: { n: 1 } });
  });
  it("a photo used in a post can't be deleted", async () => {
    const s = await desk(); const asset = randomUUID();
    await as(s.user, (q) => q("insert into brand_assets (id,tenant_id,brand_id,kind,name,mime,bytes,width,height) values ($1,$2,$3,'photo','p.png','image/png',10,10,10)", [asset, s.tenant, s.brand]));
    await request(s.user, s.tenant, s.brand, { captions: own, asset }); await expect(as(s.user, (q) => q("delete from brand_assets where id=$1", [asset]))).rejects.toThrow(/ASSET_IN_USE/);
  });
  it("nothing can be posted before approval, and editing an approved post needs a new approval", async () => {
    const s = await desk(); const writer = await addMember(s.tenant, s.user, "content_writer"); const id = await request(writer.id, s.tenant, s.brand, { captions: own });
    await expect(deliver(s.user, id, "x")).rejects.toThrow(/POST_NOT_APPROVED/); const a = await submit(writer.id, id);
    await expect(decide(writer.id, a)).rejects.toThrow(/FORBIDDEN/); await expect(decide(s.user, a, false, "")).rejects.toThrow(/REASON_REQUIRED/);
    await decide(s.user, a, false, "Mention the date"); expect((await post(id)).status).toBe("changes_requested");
    await save(writer.id, id, { facebook: "New words" }); expect(await post(id)).toMatchObject({ status: "draft", title: "New title", channels: ["facebook"] });
    const b = await submit(writer.id, id); await save(writer.id, id, { facebook: "Newer words" }); await expect(decide(s.user, b)).rejects.toThrow(/ALREADY_DECIDED/);
    await decide(s.user, await submit(writer.id, id)); await expect(deliver(writer.id, id, "facebook")).rejects.toThrow(/FORBIDDEN/);
    await save(writer.id, id, own); await expect(deliver(s.user, id, "facebook")).rejects.toThrow(/POST_NOT_APPROVED/); expect(await one("select count(*) from social_deliveries where post_id=$1", [id])).toBe(0);
    await expect(save(writer.id, id, own, { expected: randomUUID() })).rejects.toThrow(/EDIT_CONFLICT/);
  });
  it("tracks each channel, allows undo, and locks the words once something is posted", async () => {
    const s = await approved(); await expect(deliver(s.user, s.id, "instagram")).rejects.toThrow(/NOT_FOUND/); await expect(deliver(s.user, s.id, "x", "posted", "javascript:alert(1)")).rejects.toThrow(/check constraint/);
    await deliver(s.user, s.id, "x", "posted", "https://x.com/a/1"); expect((await post(s.id)).status).toBe("approved"); await expect(save(s.user, s.id, own)).rejects.toThrow(/POST_CLOSED/);
    await deliver(s.user, s.id, "facebook", "skipped"); expect((await post(s.id)).status).toBe("posted"); expect(await quota(s.tenant)).toEqual([1, 0]);
    await deliver(s.user, s.id, "x", "pending"); expect((await post(s.id)).status).toBe("approved"); expect((await sql("select url, settled_by from social_deliveries where post_id=$1 and channel='x'", [s.id]))[0]).toEqual({ url: null, settled_by: null });
    await deliver(s.user, s.id, "x", "skipped"); expect((await post(s.id)).status).toBe("skipped");
  });
});

it("extra social accounts can't be sold while accounts can't be connected", async () => {
  const s = await desk(); const code = `soc${Date.now()}`;
  await sql("insert into addons (code,name,feature_key,units,billing,amount_minor) values ($1,'Extra account','social_accounts',1,'recurring',10000)", [code]);
  try { await expect(order(s.user, { tenant: s.tenant, kind: "addon", addon: code })).rejects.toThrow(/ADDON_NOT_RELEASED/); await order(s.user, { tenant: s.tenant, kind: "addon", addon: "poster_pack_50" }); }
  finally { await sql("delete from addons where code=$1", [code]); }
});
