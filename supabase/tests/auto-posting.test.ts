import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, staff, type Row } from "./helpers";
afterAll(() => pool.end());

const digits = () => String(Math.floor(1e14 + Math.random() * 9e14));
type Desk = { tenant: string; brand: string; user: string; page: string; insta: string };
async function desk(): Promise<Desk> { const c = await company("growth"); return { tenant: c.tenant, brand: await addBrand(c.owner.id, c.tenant), user: c.owner.id, page: digits(), insta: digits() }; }
const connect = async (d: Desk, on = true) => {
  const s = await staff("super_admin"); await as(s.id, (q) => q("select admin_connect_page($1,$2,'Kaveri',$3,$4)", [d.tenant, d.brand, d.page, d.insta]));
  if (on) { for (const a of await accounts(d)) await as(d.user, (q) => q("select set_social_account($1,true)", [a.id])); await sql("update social_accounts set on_since=now()-interval '3 days' where brand_id=$1", [d.brand]); }
};
const accounts = (d: Desk) => sql("select * from social_accounts where brand_id=$1 order by channel", [d.brand]);
const practise = (d: Desk, user = d.user) => as(user, (q) => q("select start_social_practice($1,$2)", [d.tenant, d.brand]));
/** An approved post that became due this many minutes ago. Null: no date. */
async function approved(d: Desk, ago: number | null, channels = ["facebook"]) {
  const photo = (await one("insert into brand_assets (tenant_id, brand_id, kind, name, mime, bytes, width, height) values ($1,$2,'photo','p.png','image/png',10,900,900) returning id", [d.tenant, d.brand])) as string;
  const id = (await as(d.user, (q) => q("select request_post($1,$2,null,'Diwali','{\"message\":\"Festive offer\"}',$3,$4,null,$5,null,$6) id", [d.tenant, d.brand, channels, JSON.stringify(Object.fromEntries(channels.map((c) => [c, `For ${c}`]))), photo, randomUUID()])))[0]!.id as string;
  const a = (await as(d.user, (q) => q("select submit_post($1,(select current_version_id from social_posts where id=$1),'') id", [id])))[0]!.id; await as(d.user, (q) => q("select decide_approval($1,true,'')", [a]));
  if (ago !== null) { await sql("update social_posts set scheduled_at=now()-make_interval(mins=>$2), scheduled_by=$3 where id=$1", [id, ago, d.user]); await sql("update social_deliveries set created_at=now()-interval '10 days' where post_id=$1", [id]); }
  return id;
}
const clear = () => sql("update social_deliveries set state='held' where state in ('idle','sending')");
const claim = async () => (await one("select claim_social_post()")) as Row | null;
const finish = (c: Row, outcome: string, url: string | null = null, error: string | null = null) => one("select finish_social_post($1,$2,$3,$4,$5)", [c.id, c.token, outcome, url, error]) as Promise<boolean>;
const delivery = async (post: string, channel = "facebook") => (await sql("select * from social_deliveries where post_id=$1 and channel=$2", [post, channel]))[0]!;
const status = (post: string) => one("select status from social_posts where id=$1", [post]);
const now = (d: Desk, post: string, channel = "facebook", user = d.user) => as(user, (q) => q("select send_post_now($1,$2)", [post, channel]));
const told = (d: Desk, event: string) => one("select count(*)::int from notifications where tenant_id=$1 and event=$2", [d.tenant, event]) as Promise<number>;

describe("automatic posting", () => {
  it("practice goes through the motions and publishes nothing", async () => {
    await clear(); const d = await desk(), writer = await addMember(d.tenant, d.user, "support_executive"); await expect(practise(d, writer.id)).rejects.toThrow(/FORBIDDEN/); await practise(d); await practise(d); expect(await accounts(d)).toHaveLength(2); await sql("update social_accounts set on_since=now()-interval '1 day' where brand_id=$1", [d.brand]);
    const p = await approved(d, 1, ["facebook", "x"]); expect(await claim()).toBeNull(); await sql("select run_auto_posts()"); expect(await delivery(p)).toMatchObject({ state: "practised", status: "pending" }); expect((await delivery(p, "x")).state).toBe("idle"); expect(await status(p)).toBe("approved"); await sql("select run_post_reminders()"); expect(await told(d, "post_due")).toBe(1);
    const q = await approved(d, null); await now(d, q); expect((await delivery(q)).state).toBe("practised"); await expect(now(d, q, "x")).rejects.toThrow(/ACCOUNT_OFF/);
  });
  it("a real account does nothing until the company switches it on, and then only for what is due", async () => {
    await clear(); const d = await desk(); await practise(d); await connect(d, false); expect((await accounts(d)).map((a) => [a.kind, a.is_on])).toEqual([["meta", false], ["meta", false]]); const early = await approved(d, 5); expect(await claim()).toBeNull();
    for (const a of await accounts(d)) await as(d.user, (q) => q("select set_social_account($1,true)", [a.id])); expect(await claim()).toBeNull(); expect((await delivery(early)).state).toBe("idle"); await sql("update social_accounts set on_since=now()-interval '3 days' where brand_id=$1", [d.brand]);
    await sql("update social_posts set scheduled_at=now()+interval '1 hour' where id=$1", [early]); expect(await claim()).toBeNull(); await sql("update social_posts set scheduled_at=now()-interval '1 minute' where id=$1", [early]); await sql("update social_posts set status='in_review' where id=$1", [early]); expect(await claim()).toBeNull(); await sql("update social_posts set status='approved' where id=$1", [early]);
    const c = (await claim())!; expect(c).toMatchObject({ channel: "facebook", page: d.page, account: d.page, caption: "For facebook", document: null, container: null }); expect(c.photo).toContain(d.tenant); expect(await claim()).toBeNull();
    await expect(connect(await desk().then((x) => ({ ...x, page: d.page })))).rejects.toThrow(/ACCOUNT_TAKEN/);
  });
  it("is marked with its link, once, and is never sent again after an undo", async () => {
    await clear(); const d = await desk(); await connect(d); const p = await approved(d, 1), c = (await claim())!;
    for (const q of ["select archive_post($1)", "select record_delivery($1,'facebook','posted',null)", "select save_post($1,(select current_version_id from social_posts where id=$1),'x','{\"facebook\":\"y\"}',null,null)"]) await expect(as(d.user, (x) => x(q, [p])), q).rejects.toThrow(/POST_SENDING/);
    expect(await finish({ ...c, token: randomUUID() }, "posted")).toBe(false); expect(await finish(c, "posted", "https://www.facebook.com/1_2")).toBe(true); expect(await finish(c, "posted")).toBe(false); expect(await delivery(p)).toMatchObject({ status: "posted", method: "auto", url: "https://www.facebook.com/1_2", settled_by: null }); expect(await status(p)).toBe("posted"); expect(await one("select actor_type from audit_logs where entity_id=$1 and action='post.posted'", [p])).toBe("automation");
    await as(d.user, (q) => q("select record_delivery($1,'facebook','pending',null)", [p])); expect((await delivery(p)).state).toBe("held"); expect(await claim()).toBeNull();
  });
  it("tries again only when that is safe, and tells someone when it gives up", async () => {
    await clear(); const d = await desk(); await connect(d); const p = await approved(d, 1, ["facebook", "instagram"]), a = (await claim())!, b = (await claim())!; const [fb, ig] = a.channel === "facebook" ? [a, b] : [b, a]; expect(ig.account).toBe(d.insta);
    await finish(fb!, "unsure", null, "unsure"); expect(await delivery(p)).toMatchObject({ state: "unsure", status: "pending" }); expect(await told(d, "post_failed")).toBe(1); await as(d.user, (q) => q("select schedule_post($1,$2)", [p, new Date(Date.now() + 3600_000).toISOString()])); expect((await delivery(p)).state).toBe("unsure"); await sql("update social_posts set scheduled_at=now()-interval '1 minute' where id=$1", [p]);
    expect(await one("select note_post_container($1,$2,'c1')", [ig!.id, ig!.token])).toBe(true); await finish(ig!, "later", null, "unsure"); expect(await claim()).toBeNull(); await sql("update social_deliveries set next_at=now() where post_id=$1", [p]); const again = (await claim())!; expect(again).toMatchObject({ channel: "instagram", container: "c1" });
    await finish(again, "failed", null, "picture_shape"); expect(await delivery(p, "instagram")).toMatchObject({ state: "failed", error: "picture_shape" }); expect(await told(d, "post_failed")).toBe(2); expect(await claim()).toBeNull(); await now(d, p); expect((await claim())!.channel).toBe("facebook");
    const viewer = await addMember(d.tenant, d.user, "support_executive"); await expect(now(d, p, "instagram", viewer.id)).rejects.toThrow(/FORBIDDEN/); await expect(now(d, p, "instagram", (await company()).owner.id)).rejects.toThrow(/NOT_FOUND/);
  });
  it("nothing stuck or late waits in silence", async () => {
    await clear(); const d = await desk(); await connect(d); const p = await approved(d, 1, ["facebook", "instagram"]); await claim(); await claim(); await sql("update social_deliveries set sending_at=now()-interval '20 minutes' where post_id=$1", [p]); await sql("select run_auto_posts()"); expect((await delivery(p)).state).toBe("unsure"); expect((await delivery(p, "instagram")).state).toBe("idle"); await clear();
    const late = await approved(d, 400), fresh = await approved(d, 400); await sql("update social_deliveries set created_at=now() where post_id=$1", [fresh]); expect(await claim()).toBeNull(); await sql("select run_auto_posts()"); expect(await delivery(late)).toMatchObject({ state: "failed", error: "late" }); expect((await delivery(fresh)).state).toBe("idle"); // approved after its time: never ours to send
  });
  it("only reminds people about what they have to do themselves", async () => {
    await clear(); const d = await desk(); await connect(d); await approved(d, 1); await sql("select run_post_reminders()"); expect(await told(d, "post_due")).toBe(0); await approved(d, 1, ["facebook", "x"]); await sql("select run_post_reminders()"); expect(await told(d, "post_due")).toBe(1);
    for (const a of await accounts(d)) await as(d.user, (q) => q("select set_social_account($1,false)", [a.id])); expect(await claim()).toBeNull(); await sql("select run_post_reminders()"); expect(await told(d, "post_due")).toBe(2);
  });
});

describe("Facebook lead forms", () => {
  const source = (d: Desk, user = d.user) => as(user, (q) => q("select save_lead_source($1,null,$2,'meta_ads','Our Page',null,true) r", [d.tenant, d.brand])).then((r) => r[0]!.r as { id: string; key: string | null });
  const take = async () => (await one("select claim_meta_lead()")) as Row | null; const person = { name: "Asha", phone: `98${String(Math.random()).slice(2, 10)}`, email: "", city: "", interest: "", campaign: "Meta ad 7" };
  const done = (w: Row, outcome: string, lead: object = person) => one("select finish_meta_lead($1,$2,$3,$4,$5,'which flat: 2 BHK',$6)", [w.source, w.lead, w.token, outcome, JSON.stringify(lead), outcome === "read" ? null : "meta:100"]) as Promise<string>;
  const news = (page: string, lead: string) => one("select meta_lead_news($1,$2)", [page, lead]) as Promise<boolean>;
  it("arrive once, for the company whose Page it is", async () => {
    await sql("update lead_fetches set state='done'"); const d = await desk(); await expect(source(d)).rejects.toThrow(/PAGE_NOT_CONNECTED/); await connect(d); const s = await source(d); expect(s.key).toBeNull(); await expect(source(d)).rejects.toThrow(/PAGE_HAS_SOURCE/); await expect(as(d.user, (q) => q("select new_lead_source_key($1)", [s.id]))).rejects.toThrow(/NOT_FOUND/);
    const lead = digits(); expect(await news(digits(), lead)).toBe(false); expect(await news(d.page, lead)).toBe(true); expect(await news(d.page, lead)).toBe(true); const w = (await take())!; expect(w).toMatchObject({ source: s.id, lead, page: d.page }); expect(await take()).toBeNull(); expect(await done({ ...w, token: randomUUID() }, "read")).toBe("dropped"); expect(await done(w, "read")).toBe("ok"); expect(await done(w, "read")).toBe("dropped");
    expect(await sql("select name, source, consent, campaign from leads where tenant_id=$1", [d.tenant])).toEqual([{ name: "Asha", source: "meta_ads", consent: "granted", campaign: "Meta ad 7" }]); expect((await feature(d.tenant, "leads")).consumed).toBe(1);
    // The address for other systems can't be used to pretend to be Meta.
    for (const kind of ["api", "google_ads"]) expect(await one("select receive_lead($1,$2,null,'1',$3,'','','',false)", [s.id, kind, JSON.stringify(person)])).toBe("unknown");
  });
  it("are asked for again when Meta is busy, and someone can see when one can't be read", async () => {
    await sql("update lead_fetches set state='done'"); const d = await desk(); await connect(d); const s = await source(d); await news(d.page, digits()); await done((await take())!, "later"); expect(await take()).toBeNull(); await sql("update lead_fetches set next_at=now() where source_id=$1", [s.id]); await done((await take())!, "failed"); expect(await one("select last_result from lead_sources where id=$1", [s.id])).toBe("unread");
    await as(d.user, async (q) => q("select remove_social_account($1)", [(await accounts(d))[0]!.id])); expect(await sql("select 1 from lead_sources where id=$1", [s.id])).toHaveLength(0);
  });
});
