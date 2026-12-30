import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
/* The media library and search across a workspace. */
let c: Awaited<ReturnType<typeof company>>, brand: string, other: string; const me = () => c.owner.id, hash = () => randomBytes(32).toString("hex");
const call = async (user: string, q: string, p: unknown[]) => (await as(user, (x) => x(`select ${q} r`, p)))[0]!.r;
async function add(o: Record<string, unknown> = {}, user = me()) {
  const id = randomUUID(); const picture = ["photo", "logo"].includes(String(o.kind ?? "photo")); const row = { id, tenant_id: c.tenant, brand_id: brand, kind: "photo", name: "Shop front", mime: "image/jpeg", bytes: 1000, ...(picture ? { width: 900, height: 600 } : {}), ...o }; const k = Object.keys(row);
  await as(user, (q) => q(`insert into brand_assets (${k.join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row))); return id;
}
const video = (o = {}) => add({ kind: "video", name: "Film.mp4", mime: "video/mp4", ...o }); const status = (id: string) => one("select status from brand_assets where id=$1", [id]);
const save = (user: string, id: string, o: { name?: string; tags?: string[]; folder?: string | null; rights?: string } = {}) => call(user, "save_asset($1,$2,'About it',$3,$4,$5,'','2027-05-01')", [id, o.name ?? "New name", o.tags ?? [], o.folder ?? null, o.rights ?? "licensed"]);
const find = async (user: string, q: string, tenant = c.tenant) => (await as(user, (x) => x("select kind, title, detail from search_workspace($1,$2)", [tenant, q])));
beforeAll(async () => { c = await company("professional"); brand = await addBrand(me(), c.tenant, "Annam Bakery"); other = await addBrand(me(), c.tenant, "Second brand"); });

describe("files", () => {
  it("pictures are ready at once. Other files wait until the server has seen them", async () => {
    expect(await status(await add())).toBe("ready"); const v = await video(); expect(await status(v)).toBe("uploading"); await expect(as(me(), (q) => q("insert into brand_assets (tenant_id, brand_id, kind, name, mime, bytes, status) values ($1,$2,'video','x','video/mp4',1,'ready')", [c.tenant, brand]))).rejects.toThrow(/permission denied/);
    await expect(as(me(), (q) => q("update brand_assets set status='ready' where id=$1", [v]))).rejects.toThrow(/permission denied/); await expect(as(me(), (q) => q("select finish_asset($1,$2)", [v, hash()]))).rejects.toThrow(/permission denied/);
    expect(await one("select finish_asset($1,$2)", [v, hash()])).toBe(true); expect(await status(v)).toBe("ready"); expect(await one("select finish_asset($1,$2)", [v, hash()])).toBe(false);
  });
  it("takes only the types and sizes it can show", async () => {
    for (const o of [{ kind: "video", mime: "image/jpeg" }, { kind: "video", mime: "video/mp4", bytes: 52428801 }, { kind: "document", mime: "text/html" }, { kind: "audio", mime: "video/mp4" }, { kind: "photo", mime: "image/svg+xml" }, { kind: "photo", bytes: 10485761 }, { kind: "photo", width: null }, { kind: "script", mime: "application/pdf" }]) await expect(add(o), JSON.stringify(o)).rejects.toThrow(/brand_assets_file_check/);
    await add({ kind: "document", mime: "application/pdf", bytes: 52428800 });
  });
  it("notices the same file twice in one brand", async () => {
    const h = hash(); await add({ hash: h }); await expect(add({ hash: h })).rejects.toThrow(/brand_assets_same_idx/); await add({ hash: h, brand_id: other }); await add({ kind: "logo", mime: "image/png", hash: h });
    const v = await video(), w = await video(), k = hash(); await one("select finish_asset($1,$2)", [v, k]); await expect(one("select finish_asset($1,$2)", [w, k])).rejects.toThrow(/ASSET_EXISTS/); expect(await status(w)).toBe("uploading");
  });
  it("counts towards the plan's storage from the moment an upload starts, and gives it back", async () => {
    const before = (await feature(c.tenant, "storage_mb")).consumed; const v = await video({ bytes: 20 * 1048576 }); expect((await feature(c.tenant, "storage_mb")).consumed).toBe(before + 20); await as(me(), (q) => q("delete from brand_assets where id=$1", [v])); expect((await feature(c.tenant, "storage_mb")).consumed).toBe(before);
  });
  it("a video can never stand in for a picture", async () => {
    const v = await video({ name: "Not a picture" }); await one("select finish_asset($1,$2)", [v, hash()]);
    await expect(call(me(), "create_landing_page($1,$2,'P',$3,$4)", [c.tenant, brand, `v-${randomUUID().slice(0, 8)}`, JSON.stringify({ sections: [{ type: "hero", heading: "Hi", image: v }] })])).rejects.toThrow(/ASSET_NOT_FOUND/);
    await expect(sql("insert into design_versions (tenant_id, design_id, number, document, asset_ids) values ($1,gen_random_uuid(),1,'{}',$2)", [c.tenant, [v]])).rejects.toThrow(/ASSET_NOT_FOUND/);
  });
  it("details are tidied, and kept in the file's own brand", async () => {
    const f = await add(), folder = await call(me(), "save_media_folder($1,$2,null,' Diwali ')", [c.tenant, brand]), theirs = await call(me(), "save_media_folder($1,$2,null,'Diwali')", [c.tenant, other]);
    await save(me(), f, { tags: [" #Sweets ", "sweets", "", "Box"], folder }); expect((await sql("select name, tags, folder_id, rights, about from brand_assets where id=$1", [f]))[0]).toEqual({ name: "New name", tags: ["sweets", "box"], folder_id: folder, rights: "licensed", about: "About it" });
    await expect(save(me(), f, { folder: theirs })).rejects.toThrow(/NOT_FOUND/); await expect(save(me(), f, { name: " " })).rejects.toThrow(/FILE_NAME_REQUIRED/); await expect(save(me(), f, { tags: ["x".repeat(41)] })).rejects.toThrow(/INVALID_TAGS/); await expect(save(me(), f, { rights: "stolen" })).rejects.toThrow(/rights_check/);
    await expect(call(me(), "save_media_folder($1,$2,null,'DIWALI')", [c.tenant, brand])).rejects.toThrow(/FOLDER_EXISTS/); await expect(call(me(), "save_media_folder($1,$2,null,'')", [c.tenant, brand])).rejects.toThrow(/FOLDER_NAME_REQUIRED/); await expect(call(me(), "save_media_folder($1,$2,$3,'Moved')", [c.tenant, brand, theirs])).rejects.toThrow(/NOT_FOUND/);
    await call(me(), "save_media_folder($1,$2,$3,'Pongal')", [c.tenant, brand, folder]); await call(me(), "delete_media_folder($1)", [folder]); expect((await sql("select folder_id, name from brand_assets where id=$1", [f]))[0]).toEqual({ folder_id: null, name: "New name" });
  });
  it("needs the role and the brand", async () => {
    const f = await add(), v = await addMember(c.tenant, me(), "viewer"), d = await addMember(c.tenant, me(), "graphic_designer", [other]);
    expect(await as(v.id, (q) => q("select 1 from brand_assets where id=$1", [f]))).toHaveLength(1); await expect(save(v.id, f)).rejects.toThrow(/FORBIDDEN/); await expect(call(v.id, "save_media_folder($1,$2,null,'Mine')", [c.tenant, brand])).rejects.toThrow(/FORBIDDEN/); await expect(add({}, v.id)).rejects.toThrow(/row-level security/);
    expect(await as(d.id, (q) => q("select 1 from brand_assets where id=$1", [f]))).toEqual([]); await expect(save(d.id, f)).rejects.toThrow(/NOT_FOUND/); await add({ brand_id: other }, d.id); await call(d.id, "save_media_folder($1,$2,null,'Mine')", [c.tenant, other]);
  });
});

describe("search", () => {
  const lead = (name: string, phone: string, b = brand) => call(me(), "save_task($1,null,0,$2,$3,'','normal',null,'none',null,null)", [c.tenant, b, `Call ${name} on ${phone}`]);
  it("finds things of every kind by all the words typed, in any order and case", async () => {
    await lead("Meena", "98400"); await add({ name: "Rava laddu box" }); await call(me(), "save_calendar_entry($1,null,$2,'campaign','Laddu week','','2027-01-10',null)", [c.tenant, brand]); await call(me(), "add_site($1,$2,'https://www.laddu.example',true)", [c.tenant, brand]);
    expect((await find(me(), "LADDU")).map((r) => r.kind)).toEqual(["file", "plan", "site"]); expect(await find(me(), "box rava")).toMatchObject([{ title: "Rava laddu box" }]); expect(await find(me(), "box nothing")).toEqual([]); expect(await find(me(), "meena 98400")).toMatchObject([{ kind: "task" }]); expect((await find(me(), "annam")).map((r) => r.kind)).toContain("brand");
  });
  it("treats signs as text, and ignores a single letter", async () => {
    await lead("100% wool_shirt", "1"); expect(await find(me(), "%%")).toEqual([]); expect(await find(me(), "100%")).toHaveLength(1); expect(await find(me(), "wool_")).toHaveLength(1); expect(await find(me(), "woo__")).toEqual([]); expect(await find(me(), "a")).toEqual([]); expect(await find(me(), "\\")).toEqual([]); expect(await find(me(), "x' or 1=1 --")).toEqual([]);
  });
  it("finds a lead by phone however it is typed", async () => {
    const id = (await sql("select id from lead_stages where tenant_id=$1 order by sort_order limit 1", [c.tenant]))[0]!.id; await sql("insert into leads (tenant_id, brand_id, name, phone, phone_key, stage_id, source) values ($1,$2,'Ravi Kumar','+91 98411 22334','919841122334',$3,'phone')", [c.tenant, brand, id]);
    for (const q of ["98411 22334", "+91 98411-22334", "2233", "ravi"]) expect(await find(me(), q), q).toMatchObject([{ kind: "lead", title: "Ravi Kumar" }]);
  });
  it("shows only what the person may open, and never an unfinished upload", async () => {
    await video({ name: "Halwa film" }); await lead("Halwa order", "2"); await lead("Halwa other", "3", other); expect(await find(me(), "halwa")).toHaveLength(2);
    const d = await addMember(c.tenant, me(), "graphic_designer", [other]); expect(await find(d.id, "halwa")).toMatchObject([{ title: "Call Halwa other on 3" }]); const x = await company("starter"); expect(await find(x.owner.id, "halwa")).toEqual([]);
  });
});
