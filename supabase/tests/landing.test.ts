import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, staff } from "./helpers";
afterAll(() => pool.end());

type Section = Record<string, unknown>;
const hero: Section = { type: "hero", heading: "Diwali offer", text: "Ten days only" };
const page = (sections: Section[] = [hero], rest: object = {}) => JSON.stringify({ sections, ...rest });
const slug = () => `t-${randomUUID()}`.slice(0, 30).replace(/-+$/, "");
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
const row = async (id: string) => (await sql("select * from landing_pages where id=$1", [id]))[0]!;
const live = (s: string) => one("select get_landing_page($1)", [s]);
async function shop(plan = "professional") { const c = await company(plan); return { ...c, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; }
type Shop = Awaited<ReturnType<typeof shop>>;
const create = (s: Shop, content = page(), address = slug(), user = s.user) => call(user, "create_landing_page($1,$2,'Diwali page',$3,$4)", [s.tenant, s.brand, address, content]) as Promise<string>;
const save = async (s: Shop, id: string, content: string) => { const p = await row(id); return call(s.user, "save_landing_page($1,$2,$3,$4,$5)", [id, p.version, p.name, p.slug, content]); };
const publish = async (s: Shop, id: string, real = false) => call(s.user, "publish_landing_page($1,$2,$3)", [id, (await row(id)).version, real]);
const photo = (tenant: string, brand: string) => one("insert into brand_assets (tenant_id,brand_id,kind,name,mime,bytes,width,height) values ($1,$2,'photo','p','image/png',10,400,400) returning id", [tenant, brand]);
const form = (s: Shop, brand = s.brand) => call(s.user, "save_lead_form($1,null,$2,'Book','','{}','Thanks',null,true)", [s.tenant, brand]) as Promise<string>;
const token = (id: string) => one("select token from lead_forms where id=$1", [id]);
const send = (s: string, t: string, utm: object = {}) => one("select submit_landing_page($1,$2,$3,'','I agree',$4)", [s, t, JSON.stringify({ name: "Ravi", phone: `98${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}` }), JSON.stringify(utm)]);
const today = (id: string) => sql("select views, clicks, enquiries from landing_page_days where page_id=$1", [id]);

describe("what a page may hold", () => {
  it("keeps only known fields and refuses anything unsafe", async () => {
    const s = await shop(); const id = await create(s, page([{ ...hero, script: "<script>" }], { extra: 1, index: true }));
    const d = (await row(id)).draft; expect(d.sections[0]).not.toHaveProperty("script"); expect(d).not.toHaveProperty("extra"); expect(d.index).toBe(true);
    const bad: [Section[], RegExp][] = [[[], /INVALID_PAGE/], [[{ type: "iframe" }], /INVALID_PAGE/], [[{ ...hero, heading: "x".repeat(161) }], /INVALID_PAGE/], [[{ ...hero, heading: { a: 1 } }], /INVALID_PAGE/],
      [Array.from({ length: 21 }, () => hero), /INVALID_PAGE/], [[{ type: "faq", items: Array.from({ length: 13 }, () => ({})) }], /INVALID_PAGE/], [[{ type: "form" }, { type: "form" }], /INVALID_PAGE/], [[{ ...hero, image: "nope" }], /INVALID_PAGE/],
      [[{ ...hero, action: "call", target: "12" }], /INVALID_PHONE/], [[{ ...hero, image: randomUUID() }], /ASSET_NOT_FOUND/]];
    for (const target of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "//evil.example", "https://a.example/\" onclick=x", "https://"]) bad.push([[{ ...hero, action: "link", target }], /INVALID_PAGE_LINK/]);
    for (const [sections, error] of bad) await expect(create(s, page(sections)), JSON.stringify(sections).slice(0, 80)).rejects.toThrow(error);
    await expect(create(s, page([hero], { color: "red;}" }))).rejects.toThrow(/INVALID_PAGE/); await expect(create(s, "[]")).rejects.toThrow(/INVALID_PAGE/);
  });
  it("only uses the brand’s own pictures and forms", async () => {
    const s = await shop(), other = await shop(); const second = await addBrand(s.user, s.tenant);
    for (const image of [await photo(other.tenant, other.brand), await photo(s.tenant, second)]) { await expect(create(s, page([{ ...hero, image }]))).rejects.toThrow(/ASSET_NOT_FOUND/); await expect(create(s, page([hero, { type: "photos", items: [{ image }] }]))).rejects.toThrow(/ASSET_NOT_FOUND/); }
    for (const f of [await form(other), await form(s, second)]) await expect(create(s, page([hero, { type: "form", form: f }]))).rejects.toThrow(/PAGE_FORM_NOT_FOUND/);
  });
  it("needs a free, tidy address", async () => {
    const s = await shop(); const a = slug(); await create(s, page(), a); await expect(create(await shop(), page(), a)).rejects.toThrow(/PAGE_ADDRESS_TAKEN/);
    for (const x of ["ab", "Has Space", "UPPER", "-start", "end-", "a--b", "x".repeat(61), "../admin"]) await expect(create(s, page(), x), x).rejects.toThrow(/INVALID_PAGE_ADDRESS/);
  });
});

describe("editing and publishing", () => {
  it("visitors see the published copy, not the draft, until it is published again", async () => {
    const s = await shop(); const id = await create(s); const a = (await row(id)).slug; expect(await live(a)).toBeNull();
    await publish(s, id); expect((await live(a)).content.sections[0].heading).toBe("Diwali offer");
    await save(s, id, page([{ ...hero, heading: "New words" }])); expect((await live(a)).content.sections[0].heading).toBe("Diwali offer"); expect((await row(id)).published_draft).not.toBe((await row(id)).version);
    await publish(s, id); expect((await live(a)).content.sections[0].heading).toBe("New words"); expect((await row(id)).published_draft).toBe((await row(id)).version);
    const first = await one("select id from landing_page_versions where page_id=$1 and number=1", [id]); await call(s.user, "restore_landing_page($1,$2)", [id, first]);
    expect((await row(id)).draft.sections[0].heading).toBe("Diwali offer"); expect((await live(a)).content.sections[0].heading).toBe("New words");
    await call(s.user, "unpublish_landing_page($1)", [id]); expect(await live(a)).toBeNull(); await call(s.user, "delete_landing_page($1)", [id]); expect(await row(id)).toBeUndefined();
  });
  it("two editors cannot overwrite each other, and a live address stays put", async () => {
    const s = await shop(); const id = await create(s); const p = await row(id); await save(s, id, page([{ ...hero, heading: "Mine" }]));
    await expect(call(s.user, "save_landing_page($1,1,'x',$2,$3)", [id, p.slug, page()])).rejects.toThrow(/EDIT_CONFLICT/); await expect(call(s.user, "publish_landing_page($1,1,false)", [id])).rejects.toThrow(/EDIT_CONFLICT/);
    await publish(s, id); await expect(call(s.user, "save_landing_page($1,2,'x',$2,$3)", [id, slug(), page()])).rejects.toThrow(/PAGE_LIVE/);
    // Renaming the page is not an unpublished change.
    await call(s.user, "save_landing_page($1,2,'Renamed',$2,$3)", [id, p.slug, page([{ ...hero, heading: "Mine" }])]); const r = await row(id); expect(r.published_draft).toBe(r.version);
  });
  it("refuses to publish a page that would let a visitor down", async () => {
    const s = await shop(); const cases: [Section[], RegExp][] = [[[{ type: "hero" }], /PAGE_HEADING_REQUIRED/], [[hero, { type: "form" }], /PAGE_FORM_REQUIRED/], [[{ ...hero, action: "form", button: "Go" }], /PAGE_BUTTON_NO_FORM/],
      [[{ ...hero, action: "link", button: "Go" }], /PAGE_BUTTON_EMPTY/], [[{ ...hero, action: "call", target: "9840012345" }], /PAGE_BUTTON_EMPTY/], [[hero, { type: "testimonials", items: [{ text: "Great", title: "A" }] }], /TESTIMONIALS_UNCONFIRMED/]];
    for (const [sections, error] of cases) { const id = await create(s, page(sections)); await expect(publish(s, id), String(error)).rejects.toThrow(error); expect((await row(id)).published_version_id).toBeNull(); }
    const id = await create(s, page([hero, { type: "testimonials", items: [{ text: "Great", title: "A" }] }])); await publish(s, id, true);
    expect(await one("select metadata->>'testimonials_confirmed' from audit_logs where entity_id=$1 and action='landing_page.published'", [id])).toBe("true");
  });
  it("keeps the plan’s limit on live pages, even when two are published at once", async () => {
    const s = await shop(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'landing_pages',true,2,'Limit test')", [s.tenant]);
    const ids = await Promise.all(Array.from({ length: 4 }, () => create(s))); const r = await Promise.allSettled(ids.map((id) => publish(s, id)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(2); for (const x of r) if (x.status === "rejected") expect(x.reason.message).toMatch(/LIMIT_REACHED:landing_pages/);
    expect(await feature(s.tenant, "landing_pages")).toMatchObject({ consumed: 2, remaining: 0 });
    const on = ids[r.findIndex((x) => x.status === "fulfilled")]!, off = ids[r.findIndex((x) => x.status === "rejected")]!;
    await publish(s, on); await call(s.user, "unpublish_landing_page($1)", [on]); await publish(s, off);   // publishing again is free, and taking one down makes room
  });
  it("needs the module, the permission and the brand", async () => {
    const g = await shop("growth"); await expect(create(g)).rejects.toThrow(/FORBIDDEN/);
    const s = await shop(); const id = await create(s); const viewer = await addMember(s.tenant, s.user, "viewer"); await expect(create(s, page(), slug(), viewer.id)).rejects.toThrow(/FORBIDDEN/);
    await expect(call(viewer.id, "publish_landing_page($1,1,false)", [id])).rejects.toThrow(/FORBIDDEN/); expect(await as(viewer.id, (q) => q("select 1 from landing_pages"))).toEqual([]);
    const elsewhere = await addMember(s.tenant, s.user, "marketing_manager", [await addBrand(s.user, s.tenant)]);
    await expect(call(elsewhere.id, "publish_landing_page($1,1,false)", [id])).rejects.toThrow(/NOT_FOUND/); expect(await as(elsewhere.id, (q) => q("select 1 from landing_pages"))).toEqual([]);
    for (const q of ["update landing_pages set slug='x-y-z'", "insert into landing_page_versions (tenant_id) values (null)", "update landing_page_days set views=9"]) await expect(as(s.user, (r) => r(q)), q).rejects.toThrow(/permission denied/);
  });
});

describe("visitors", () => {
  it("goes dark when the brand is archived, the workspace is suspended or the subscription ends", async () => {
    const s = await shop(); const id = await create(s, page([{ ...hero, image: await photo(s.tenant, s.brand) }])); await publish(s, id); const p = await row(id); const picture = () => one("select landing_page_asset($1,$2)", [p.slug, p.asset_ids[0]]);
    expect((await live(p.slug)).live).toBe(true); expect(await picture()).toContain(s.tenant);
    const dark = async () => { expect(await live(p.slug)).toEqual({ live: false }); expect(await picture()).toBeNull(); };
    await sql("update brands set status='archived' where id=$1", [s.brand]); await dark(); await sql("update brands set status='active' where id=$1", [s.brand]);
    const admin = await staff(); await sql("update tenants set status='suspended' where id=$1", [s.tenant]); await dark(); await sql("update tenants set status='active' where id=$1", [s.tenant]); expect(admin.id).toBeTruthy();
    await sql("update subscriptions set status='expired' where tenant_id=$1", [s.tenant]); await dark();
  });
  it("shows only pictures on the live page, and a used picture cannot be deleted", async () => {
    const s = await shop(); const used = await photo(s.tenant, s.brand), other = await photo(s.tenant, s.brand); const id = await create(s, page([hero, { type: "photos", items: [{ image: used }] }])); const a = (await row(id)).slug;
    const path = (x: string) => one("select landing_page_asset($1,$2)", [a, x]); expect(await path(used)).toBeNull(); await publish(s, id); expect(await path(used)).toBeTruthy(); expect(await path(other)).toBeNull();
    await save(s, id, page([hero, { type: "photos", items: [{ image: other }] }])); expect(await path(other)).toBeNull();
    for (const x of [used, other]) await expect(as(s.user, (q) => q("delete from brand_assets where id=$1", [x]))).rejects.toThrow(/ASSET_IN_USE/);
  });
  it("turns an enquiry into a lead with the page as its campaign, and counts it", async () => {
    const s = await shop(); const f = await form(s), t = await token(f); const id = await create(s, page([{ ...hero, button: "Book", action: "form" }, { type: "form", form: f }])); const a = (await row(id)).slug;
    expect(await send(a, t)).toBe(false); await publish(s, id); expect((await live(a)).form).toMatchObject({ open: true, token: t });
    expect(await send(a, t)).toBe(true); expect(await send(a, t, { utm_campaign: "whatsapp-blast" })).toBe(true); expect(await send(a, await token(await form(s)))).toBe(false);
    expect((await sql("select campaign from leads where tenant_id=$1 order by created_at", [s.tenant])).map((r) => r.campaign)).toEqual(["Diwali page", "whatsapp-blast"]);
    for (const k of ["view", "view", "click", "enquiry", "x"]) await sql("select count_landing_event($1,$2)", [a, k]); await sql("select count_landing_event('no-such-page','view')");
    expect(await today(id)).toEqual([{ views: 2, clicks: 1, enquiries: 2 }]);
    await call(s.user, "unpublish_landing_page($1)", [id]); await sql("select count_landing_event($1,'view')", [a]); expect((await today(id))[0]!.views).toBe(2); expect(await send(a, t)).toBe(false);
  });
});

describe("testing two versions", () => {
  const start = async (s: Shop, id: string, user = s.user) => call(user, "start_page_test($1,$2,false)", [id, (await row(id)).version]) as Promise<string>; const test = async (id: string) => (await sql("select * from landing_page_tests where id=$1", [id]))[0]!; const changed = page([{ ...hero, heading: "Half price" }]);
  it("shows both versions, counts each one, and keeps the chosen one", async () => {
    const s = await shop(); const a = slug(), [fa, fb] = [await form(s), await form(s)]; const id = await create(s, page([hero, { type: "form", form: fa }]), a); await publish(s, id); await save(s, id, page([{ ...hero, heading: "Half price" }, { type: "form", form: fb }])); const before = await row(id); const t = await start(s, id);
    expect(await row(id)).toMatchObject({ published_version_id: before.published_version_id, published_draft: before.published_draft }); const seen = await live(a); expect(seen.content.sections[0].heading).toBe("Diwali offer"); expect(seen.test).toMatchObject({ id: t, content: { sections: [{ heading: "Half price" }, {}] }, form: { token: await token(fb) } });
    for (const v of ["a", "b", "b", null, "c"]) await one("select count_landing_event($1,'view',$2)", [a, v]); await one("select count_landing_event($1,'click','b')", [a]); await one("select count_landing_event($1,'view')", [a]);
    expect(await one("select submit_landing_page($1,$2,'{\"name\":\"R\",\"phone\":\"9840011199\"}','','Yes','{}','b')", [a, await token(fb)])).toBe(true); expect(await test(t)).toMatchObject({ views_a: 1, views_b: 2, clicks_b: 1, enquiries_a: 0, enquiries_b: 1 }); expect(await today(id)).toEqual([{ views: 6, clicks: 1, enquiries: 1 }]);
    await expect(publish(s, id)).rejects.toThrow(/PAGE_TEST_RUNNING/); await expect(start(s, id)).rejects.toThrow(/PAGE_TEST_RUNNING/); await call(s.user, "end_page_test($1,'b')", [t]); const after = await live(a); expect(after.content.sections[0].heading).toBe("Half price"); expect(after.test).toBeNull(); expect(await row(id)).toMatchObject({ published_draft: before.version });
    await one("select count_landing_event($1,'view','b')", [a]); await call(s.user, "end_page_test($1,'a')", [t]); expect(await test(t)).toMatchObject({ views_b: 2, winner: "b", status: "ended" });
  });
  it("starts only from a live page with saved changes, and stops when the page goes offline", async () => {
    const s = await shop(); const a = slug(); const id = await create(s, page(), a); await expect(start(s, id)).rejects.toThrow(/PAGE_NOT_LIVE/); await publish(s, id); await expect(start(s, id)).rejects.toThrow(/PAGE_TEST_SAME/); await save(s, id, page([{ ...hero, heading: "" }])); await expect(start(s, id)).rejects.toThrow(); expect((await live(a)).test).toBeNull();
    await save(s, id, changed); const t = await start(s, id); await expect(call(s.user, "end_page_test($1,'x')", [t])).rejects.toThrow(/INVALID_PAGE/); await call(s.user, "unpublish_landing_page($1)", [id]); expect(await test(t)).toMatchObject({ status: "ended", winner: "a" });
    const writer = await addMember(s.tenant, s.user, "viewer", null); await publish(s, id); await save(s, id, page()); await expect(start(s, id, writer.id)).rejects.toThrow(/NOT_FOUND|FORBIDDEN/);
  });
  it("lets visitors load a picture used only in the changed version", async () => {
    const s = await shop(); const a = slug(), image = await photo(s.tenant, s.brand); await sql("update brand_assets set storage_path='x/y.png' where id=$1", [image]).catch(() => undefined); const path = () => one("select landing_page_asset($1,$2)", [a, image]);
    const id = await create(s, page(), a); await publish(s, id); await save(s, id, page([{ ...hero, image }])); expect(await path()).toBeFalsy(); const t = await start(s, id); expect(await path()).toBeTruthy(); await call(s.user, "end_page_test($1,'a')", [t]); expect(await path()).toBeFalsy();
  });
});
