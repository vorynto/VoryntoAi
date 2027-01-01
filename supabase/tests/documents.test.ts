import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, type Row } from "./helpers";
afterAll(() => pool.end());
beforeAll(async () => { await sql("delete from ai_jobs"); });
/* Documents that facts are taken from. */
type Desk = { user: string; tenant: string; brand: string };
const desk = async (): Promise<Desk> => { const c = await company("growth"); return { tenant: c.tenant, user: c.owner.id, brand: await addBrand(c.owner.id, c.tenant) }; };
const file = async (s: Desk, o: { mime?: string; bytes?: number; brand?: string; ready?: boolean } = {}) => { const id = randomUUID(); await as(s.user, (q) => q("insert into brand_assets (id, tenant_id, brand_id, kind, name, mime, bytes) values ($1,$2,$3,'document','Prices.csv',$4,$5)", [id, s.tenant, o.brand ?? s.brand, o.mime ?? "text/csv", o.bytes ?? 500])); if (o.ready !== false) await one("select finish_asset($1,$2)", [id, randomUUID().replaceAll("-", "").repeat(2)]); return id; };
const call = async (user: string, f: string, p: unknown[]) => (await as(user, (q) => q(`select ${f} r`, p)))[0]!.r;
const read = (s: Desk, id: string, user = s.user) => call(user, "read_document($1)", [id]);
const claim = async () => (await one("select claim_ai_job('test', 60)")) as Row | null;
const parts = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ kind: "price", title: `Saree ${i + 1}`, body: `Price: ${i + 1}` })));
const done = (j: Row, n = 3, notes: string[] = []) => one("select complete_document($1,$2,$3,$4)", [j.id, j.token, parts(n), notes]);
const doc = async (id: string) => (await sql("select * from knowledge_documents where asset_id=$1", [id]))[0]!;
const facts = (s: Desk) => sql("select title, source, brand_id, document_id from knowledge_facts where tenant_id=$1 order by title", [s.tenant]);

describe("reading", () => {
  it("goes through the queue once, uses no credits, and makes no fact by itself", async () => {
    const s = await desk(), id = await file(s); await read(s, id); await read(s, id); expect(await one("select count(*)::int from ai_jobs where entity_id=$1", [id])).toBe(1);
    const j = (await claim())!; expect(j).toMatchObject({ kind: "document.read", document: { path: `${s.tenant}/${s.brand}/${id}`, mime: "text/csv", name: "Prices.csv" } }); expect(j.providers).toEqual([]);
    expect(await one("select complete_document($1,$2,$3,'{}')", [j.id, randomUUID(), parts(1)])).toBe(false); expect(await done(j, 3, ["hidden"])).toBe(true); expect(await done(j)).toBe(false);
    expect(await doc(id)).toMatchObject({ status: "ready", notes: ["hidden"] }); expect(await facts(s)).toEqual([]); const f = await feature(s.tenant, "ai_credits"); expect([f.consumed, f.reserved]).toEqual([0, 0]);
  });
  it("says why it failed, and can be tried again", async () => {
    const s = await desk(), id = await file(s); await read(s, id); let j = (await claim())!; await one("select fail_ai_job($1,$2,'locked',false)", [j.id, j.token]); expect(await doc(id)).toMatchObject({ status: "failed", failure: "locked" });
    await read(s, id); expect(await doc(id)).toMatchObject({ status: "reading", failure: "", tries: 2 }); j = (await claim())!; await done(j, 0); expect(await doc(id)).toMatchObject({ status: "failed", failure: "no_text" });
  });
  it("takes only finished files it can read, up to 20 MB", async () => {
    const s = await desk(); await expect(read(s, await file(s, { ready: false }))).rejects.toThrow(/NOT_FOUND/); await expect(read(s, await file(s, { bytes: 20971521 }))).rejects.toThrow(/DOCUMENT_TOO_LARGE/); await expect(file(s, { mime: "application/msword" })).rejects.toThrow(/brand_assets_file_check/);
    for (const mime of ["application/pdf", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]) await file(s, { mime });
    await sql("insert into ai_jobs (tenant_id, kind, entity_id, input, idempotency_key, status) select $1::uuid,'document.read',gen_random_uuid(),'{}','many-'||$1::text||n,'succeeded' from generate_series(1,50) n", [s.tenant]); await expect(read(s, await file(s))).rejects.toThrow(/TOO_MANY_DOCUMENTS/);
  });
  it("stops when the file is deleted while it is being read", async () => { const s = await desk(), id = await file(s); await read(s, id); const j = (await claim())!; await sql("delete from brand_assets where id=$1", [id]); expect(await done(j)).toBe(false); expect(await one("select status from ai_jobs where id=$1", [j.id])).toBe("cancelled"); });
});
describe("keeping", () => {
  const ready = async (s: Desk, n = 3) => { const id = await file(s); await read(s, id); await done((await claim())!, n); return id; };
  it("turns only the chosen parts into facts, once, and can take them all back", async () => {
    const s = await desk(), id = await ready(s); await expect(call(s.user, "keep_document_parts($1,'{}')", [id])).rejects.toThrow(/NO_PARTS_CHOSEN/); expect(await call(s.user, "keep_document_parts($1,'{1,3,99}')", [id])).toBe(2);
    expect(await facts(s)).toEqual(["Saree 1", "Saree 3"].map((title) => ({ title, source: "Prices.csv", brand_id: s.brand, document_id: id }))); await expect(call(s.user, "keep_document_parts($1,'{1}')", [id])).rejects.toThrow(/NO_PARTS_CHOSEN/);
    expect(await one("select cardinality(app.facts_for($1,$2,'saree'))", [s.tenant, s.brand])).toBe(2); expect(await call(s.user, "forget_document($1)", [id])).toBe(2); expect(await facts(s)).toEqual([]); expect(await call(s.user, "keep_document_parts($1,'{1,2}')", [id])).toBe(2);
    await sql("delete from brand_assets where id=$1", [id]); expect((await facts(s)).map((f) => f.document_id)).toEqual([null, null]); // deleting the file leaves what was learned from it
  });
  it("keeps the limit of 1,000 facts", async () => { const s = await desk(), id = await ready(s); await sql("insert into knowledge_facts (tenant_id, kind, title, body) select $1,'other','x'||n,'y' from generate_series(1,998) n", [s.tenant]); await expect(call(s.user, "keep_document_parts($1,'{1,2,3}')", [id])).rejects.toThrow(/TOO_MANY_FACTS/); expect(await call(s.user, "keep_document_parts($1,'{1,2}')", [id])).toBe(2); });
  it("is only for people who may edit that brand", async () => {
    const s = await desk(), second = await addBrand(s.user, s.tenant, "Second"), id = await ready(s); const writer = await addMember(s.tenant, s.user, "content_writer"), elsewhere = await addMember(s.tenant, s.user, "marketing_manager", [second]), stranger = await desk();
    const why: [string, RegExp][] = [[writer.id, /FORBIDDEN/], [elsewhere.id, /NOT_FOUND/], [stranger.user, /NOT_FOUND/]];
    for (const [user, e] of why) { for (const f of ["read_document($1)", "keep_document_parts($1,'{1}')", "forget_document($1)"]) await expect(call(user, f, [id]), f).rejects.toThrow(e); for (const t of ["knowledge_documents", "document_parts"]) expect(await as(user, (q) => q(`select * from ${t} where asset_id=$1`, [id])), t).toEqual([]); }
    expect(await as(s.user, (q) => q("select n from document_parts where asset_id=$1", [id]))).toHaveLength(3);
  });
});
