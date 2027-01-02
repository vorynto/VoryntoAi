import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, staff, type Row } from "./helpers";

afterAll(() => pool.end());
beforeAll(async () => { await sql("delete from ai_jobs"); await sql("update ai_providers set is_enabled=false, model='', daily_budget_micros=null"); });

const doc = (assetId?: string) => JSON.stringify({ v: 1, layers: [{ id: "a", type: "text", text: "Hi" }, ...(assetId ? [{ id: "b", type: "image", assetId }] : [])] });
const request = (user: string, tenant: string, brand: string, o: { key?: string; design?: string | null; brief?: object } = {}) =>
  as(user, (q) => q("select request_poster($1,$2,$3,'Diwali offer',$4,'instagram_square',$5) id", [tenant, brand, o.design ?? null, JSON.stringify(o.brief ?? { message: "Festival offer on sarees" }), o.key ?? randomUUID()])).then((r) => r[0]!.id as string);
const claim = async () => (await one("select claim_ai_job('test', 60)")) as Row | null;
const complete = (j: Row, versions: object[] = [{ name: "A", made_with: "rules", document: JSON.parse(doc()) }, { name: "B", made_with: "rules", document: JSON.parse(doc()) }]) =>
  one("select complete_poster_job($1,$2,$3)", [j.id, j.token, JSON.stringify(versions)]);
const design = async (id: string) => (await sql("select * from designs where id=$1", [id]))[0]!;
const quota = async (t: string) => { const f = await feature(t, "poster_generations"); return [f.consumed, f.reserved]; };
const addPhoto = async (user: string, tenant: string, brand: string, bytes = 1000) => {
  const id = randomUUID();
  await as(user, (q) => q("insert into brand_assets (id,tenant_id,brand_id,kind,name,mime,bytes,width,height) values ($1,$2,$3,'photo','p.png','image/png',$4,10,10)", [id, tenant, brand, bytes]));
  return id;
};
async function studio(plan = "growth") { const c = await company(plan); return { ...c, brand: await addBrand(c.owner.id, c.tenant) }; }
async function ready() { const s = await studio(); const id = await request(s.owner.id, s.tenant, s.brand); await complete((await claim())!); return { ...s, id, current: (await design(id)).current_version_id as string }; }

describe("generation", () => {
  it("holds quota while queued and uses it once when the poster is ready", async () => {
    const s = await studio(); const key = randomUUID();
    const id = await request(s.owner.id, s.tenant, s.brand, { key });
    expect(await request(s.owner.id, s.tenant, s.brand, { key })).toBe(id);
    expect(await quota(s.tenant)).toEqual([0, 1]);
    const j = (await claim())!;
    expect(j.brand.id).toBe(s.brand);
    expect(await claim()).toBeNull();
    expect(await complete(j)).toBe(true);
    expect(await complete(j)).toBe(false);
    expect(await quota(s.tenant)).toEqual([1, 0]);
    expect(await design(id)).toMatchObject({ status: "draft", failure: null });
    expect(await one("select count(*) from design_versions where design_id=$1", [id])).toBe(2);
  });

  it("simultaneous requests cannot pass the plan limit", async () => {
    const s = await studio();
    const admin = await staff();
    await as(admin.id, (q) => q("select admin_set_override($1,'poster_generations',true,false,2,null,'Testing the limit')", [s.tenant]));
    const r = await Promise.allSettled(Array.from({ length: 4 }, () => request(s.owner.id, s.tenant, s.brand)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(2);
    expect(r.filter((x) => x.status === "rejected").map((x) => (x as PromiseRejectedResult).reason.message)).toEqual(Array(2).fill(expect.stringMatching(/LIMIT_REACHED:poster_generations/)));
    expect(await one("select count(*) from designs where tenant_id=$1", [s.tenant])).toBe(2);
    await sql("delete from ai_jobs where tenant_id=$1", [s.tenant]);
  });

  it("a failed job is retried, then given up, and never charged", async () => {
    const s = await studio(); const id = await request(s.owner.id, s.tenant, s.brand);
    for (const expected of ["retrying", "retrying", "failed"]) {
      const j = (await claim())!;
      expect(await one("select fail_ai_job($1,$2,'boom',true)", [j.id, j.token])).toBe(expected);
      await sql("update ai_jobs set run_after=now() where id=$1", [j.id]);
    }
    expect(await design(id)).toMatchObject({ status: "failed", failure: "boom" });
    expect(await quota(s.tenant)).toEqual([0, 0]);
  });

  it("a job whose worker died is picked up again, and the dead worker's late answer is ignored", async () => {
    const s = await studio(); await request(s.owner.id, s.tenant, s.brand);
    const first = (await claim())!;
    await sql("update ai_jobs set locked_until=now()-interval '1 second' where id=$1", [first.id]);
    const second = (await claim())!;
    expect(second.id).toBe(first.id);
    expect(await complete(first)).toBe(false);
    expect(await one("select fail_ai_job($1,$2,'late',false)", [first.id, first.token])).toBe("stale");
    expect(await complete(second)).toBe(true);
    expect(await quota(s.tenant)).toEqual([1, 0]);
  });

  it("cancelling gives the quota back and drops the result", async () => {
    const s = await studio(); const id = await request(s.owner.id, s.tenant, s.brand); const j = (await claim())!;
    await as(s.owner.id, (q) => q("select cancel_poster($1)", [id]));
    expect(await complete(j)).toBe(false);
    expect((await design(id)).status).toBe("cancelled");
    expect(await quota(s.tenant)).toEqual([0, 0]);
  });

  it("is refused for viewers, other companies, other brands and suspended companies", async () => {
    const s = await studio(); const other = await studio(); const b2 = await addBrand(s.owner.id, s.tenant);
    const viewer = await addMember(s.tenant, s.owner.id, "viewer"); const limited = await addMember(s.tenant, s.owner.id, "graphic_designer", [b2]);
    await expect(request(viewer.id, s.tenant, s.brand)).rejects.toThrow(/no_permission/);
    await expect(request(limited.id, s.tenant, s.brand)).rejects.toThrow(/no_brand_access/);
    await expect(request(other.owner.id, s.tenant, s.brand)).rejects.toThrow(/not_a_member/);
    await expect(request(s.owner.id, s.tenant, other.brand)).rejects.toThrow(/BRAND_NOT_ACTIVE/);
    const photo = await addPhoto(other.owner.id, other.tenant, other.brand);
    await expect(request(s.owner.id, s.tenant, s.brand, { brief: { message: "Use this photo", photoId: photo } })).rejects.toThrow(/ASSET_NOT_FOUND/);
    await sql("update tenants set status='suspended' where id=$1", [s.tenant]);
    await expect(request(s.owner.id, s.tenant, s.brand)).rejects.toThrow(/suspended/);
  });
});

describe("editing and approval", () => {
  it("saves edits as new versions and refuses to overwrite someone else's", async () => {
    const s = await ready();
    const save = (expected: string, d = doc()) => as(s.owner.id, (q) => q("select save_design_version($1,$2,$3) id", [s.id, expected, d])).then((r) => r[0]!.id);
    const v = await save(s.current);
    await expect(save(s.current)).rejects.toThrow(/EDIT_CONFLICT/);
    await expect(save(v, "{}")).rejects.toThrow(/INVALID_DOCUMENT/);
    const other = await studio(); const foreign = await addPhoto(other.owner.id, other.tenant, other.brand);
    await expect(save(v, doc(foreign))).rejects.toThrow(/ASSET_NOT_FOUND/);
    await expect(sql("update design_versions set name='x' where id=$1", [v])).rejects.toThrow();
  });

  it("only approved content can be exported, and editing afterwards does not change it", async () => {
    const s = await ready(); const o = s.owner.id;
    const submit = (v: string) => as(o, (q) => q("select submit_design($1,$2,'') id", [s.id, v])).then((r) => r[0]!.id);
    const exportIt = (u = o) => as(u, (q) => q("select export_design($1,'png') x", [s.id])).then((r) => r[0]!.x);
    await expect(exportIt()).rejects.toThrow(/NOT_APPROVED/);
    const designer = await addMember(s.tenant, o, "graphic_designer");
    let a = await submit(s.current);
    await expect(as(designer.id, (q) => q("select decide_approval($1,true,'')", [a]))).rejects.toThrow(/no_permission/);
    await expect(as(o, (q) => q("select decide_approval($1,false,'')", [a]))).rejects.toThrow(/REASON_REQUIRED/);
    await as(o, (q) => q("select decide_approval($1,false,'Make the price larger')", [a]));
    expect((await design(s.id)).status).toBe("changes_requested");
    a = await submit(s.current);
    await as(o, (q) => q("select decide_approval($1,true,'')", [a]));
    await expect(as(o, (q) => q("select decide_approval($1,true,'')", [a]))).rejects.toThrow(/ALREADY_DECIDED/);
    const before = await exportIt(designer.id);
    await as(o, (q) => q("select save_design_version($1,$2,$3)", [s.id, s.current, JSON.stringify({ v: 1, layers: [{ id: "z" }] })]));
    expect((await design(s.id)).status).toBe("draft");
    expect(await exportIt()).toEqual(before);
    expect(await one("select count(*) from audit_logs where tenant_id=$1 and action='design.exported'", [s.tenant])).toBe(2);
  });

  it("an edit withdraws a pending approval", async () => {
    const s = await ready(); const o = s.owner.id;
    const [a] = await as(o, (q) => q("select submit_design($1,$2,'') id", [s.id, s.current]));
    await as(o, (q) => q("select save_design_version($1,$2,$3)", [s.id, s.current, doc()]));
    await expect(as(o, (q) => q("select decide_approval($1,true,'')", [a!.id]))).rejects.toThrow(/ALREADY_DECIDED/);
    expect(await one("select status from approvals where id=$1", [a!.id])).toBe("withdrawn");
  });
});

describe("brand assets", () => {
  it("count towards the storage limit, and files in use cannot be deleted", async () => {
    const s = await ready(); const admin = await staff();
    await as(admin.id, (q) => q("select admin_set_override($1,'storage_mb',true,false,3,null,'Testing the limit')", [s.tenant]));
    const photo = await addPhoto(s.owner.id, s.tenant, s.brand, 1_500_000);
    expect((await feature(s.tenant, "storage_mb")).consumed).toBe(2);
    await expect(addPhoto(s.owner.id, s.tenant, s.brand, 2_000_000)).rejects.toThrow(/LIMIT_REACHED:storage_mb/);
    await as(s.owner.id, (q) => q("select save_design_version($1,$2,$3)", [s.id, s.current, doc(photo)]));
    const del = (id: string) => as(s.owner.id, (q) => q("delete from brand_assets where id=$1", [id]));
    await expect(del(photo)).rejects.toThrow(/ASSET_IN_USE/);
    const spare = await addPhoto(s.owner.id, s.tenant, s.brand, 1000);
    await del(spare);
    expect((await feature(s.tenant, "storage_mb")).consumed).toBe(2);
    await sql("delete from brands where id=$1", [s.brand]);
    expect((await feature(s.tenant, "storage_mb")).consumed).toBe(0);
  });
  it("cannot be registered in another company or with a chosen path", async () => {
    const [a, b] = [await studio(), await studio()];
    await expect(addPhoto(a.owner.id, b.tenant, b.brand)).rejects.toThrow(/row-level security/);
    await expect(as(a.owner.id, (q) => q("insert into brand_assets (tenant_id,brand_id,kind,name,mime,bytes,width,height,storage_path) values ($1,$2,'logo','x','image/png',1,1,1,'elsewhere')", [a.tenant, a.brand]))).rejects.toThrow();
  });
});

describe("AI providers", () => {
  it("external models need the company's consent and stop at the daily budget", async () => {
    const admin = await staff(); const s = await studio();
    const save = (k: string, on: boolean, model: string, budget: number | null = null) => as(admin.id, (q) => q("select admin_save_ai_provider($1,$2,$3,10,4000000,20000000,$4)", [k, on, model, budget]));
    await expect(save("local", true, "")).rejects.toThrow(/MODEL_REQUIRED/);
    await expect(as(s.owner.id, (q) => q("select admin_save_ai_provider('local',true,'m',1,0,0,null)"))).rejects.toThrow(/FORBIDDEN/);
    await save("anthropic", true, "test-model", 1000);
    const usable = async () => (await sql("select key from app.usable_providers($1)", [s.tenant])).map((r) => r.key);
    expect(await usable()).toEqual([]);
    const viewer = await addMember(s.tenant, s.owner.id, "viewer");
    await expect(as(viewer.id, (q) => q("select set_ai_settings($1,true)", [s.tenant]))).rejects.toThrow(/FORBIDDEN/);
    await as(s.owner.id, (q) => q("select set_ai_settings($1,true)", [s.tenant]));
    expect(await usable()).toEqual(["anthropic"]);
    await sql("select record_ai_run($1,null,'graphic_designer','poster.copy','anthropic','test-model','succeeded',null,100,50,900)", [s.tenant]);
    expect(await one("select cost_micros from ai_runs where tenant_id=$1", [s.tenant])).toBe(1400);
    expect(await usable()).toEqual([]);
    expect((await as(admin.id, (q) => q("select admin_ai_overview() o")))[0]!.o.usage[0]).toMatchObject({ provider: "anthropic" });
    await save("anthropic", false, "");
    await sql("delete from ai_runs where tenant_id=$1", [s.tenant]);
  });
});

describe("platform pages", () => {
  const call = async (user: string, q: string, p: unknown[] = []) => (await as(user, (x) => x(`select ${q} r`, p)))[0]!.r;
  it("an agent that is switched off is given no model", async () => {
    const admin = await staff("ai_infra_admin"), content = await staff("content_admin"), s = await studio(); await call(admin.id, "admin_save_ai_provider('local',true,'m',1,0,0,null)");
    const next = async () => { await sql("update ai_jobs set status='cancelled' where status in ('queued','running')"); await request(s.owner.id, s.tenant, s.brand); return (await one("select claim_ai_job('t',60)")).providers.length; };
    try { expect(await next()).toBe(1); await expect(call(content.id, "admin_set_agent('graphic_designer',false)")).rejects.toThrow(/FORBIDDEN/); await expect(call(s.owner.id, "admin_agents()")).rejects.toThrow(/FORBIDDEN/);
      await call(admin.id, "admin_set_agent('graphic_designer',false)"); expect(await next()).toBe(0); expect((await call(admin.id, "admin_agents()")).find((a: Row) => a.key === "graphic_designer")).toMatchObject({ is_enabled: false }); await expect(call(admin.id, "admin_set_agent('x',true)")).rejects.toThrow(/NOT_FOUND/);
    } finally { await sql("update ai_agents set is_enabled = true"); await sql("update ai_providers set is_enabled=false, model='' where key='local'"); await sql("update ai_jobs set status='cancelled' where status in ('queued','running')"); }
  });
  it("guidance reaches the right kind of business once it is published", async () => {
    const content = await staff("content_admin"), s = await studio(), word = s.tenant.slice(0, 8); const save = (o: { id?: string; version?: number; category?: string; title?: string; body?: string; on?: boolean }) => call(content.id, "admin_save_guidance($1,$2,$3,$4,$5,$6,1)", [o.id ?? null, o.version ?? null, o.category ?? "", o.title ?? "Note", o.body ?? "Text", o.on ?? true]);
    await sql("update tenants set business_category=$2 where id=$1", [s.tenant, word]); const told = () => one("select app.guidance_for($1)", [word]);
    const draft = await save({ category: word, on: false }); await save({ category: "elsewhere" }); expect((await told()).filter((g: Row) => g.title === "Note")).toEqual([]); await save({ id: draft, version: 1, category: word }); expect((await told())[0]).toEqual({ title: "Note", text: "Text" });
    await sql("update ai_jobs set status='cancelled' where status in ('queued','running')"); await request(s.owner.id, s.tenant, s.brand); expect((await one("select claim_ai_job('t',60)")).business.guidance[0]).toEqual({ title: "Note", text: "Text" }); await sql("update ai_jobs set status='cancelled' where status in ('queued','running')");
    await expect(save({ id: draft, version: 1 })).rejects.toThrow(/EDIT_CONFLICT/); await expect(save({ body: " " })).rejects.toThrow(/GUIDANCE_REQUIRED/); await expect(as(s.owner.id, (q) => q("select admin_save_guidance(null,0,'','x','x',true,1)"))).rejects.toThrow(/FORBIDDEN/); expect(await as(s.owner.id, (q) => q("select 1 from platform_guidance"))).toEqual([]);
    await sql("delete from platform_guidance where title='Note'");
  });
  it("playbooks: companies read what is shown, figures need a source, and care notes reach the AI agents", async () => {
    const content = await staff("content_admin"), s = await studio(), word = `k${s.tenant.slice(0, 8)}`; const save = (d: Row, id: string | null = null, version = 0, who = content.id) => call(who, "admin_save_playbook($1,$2,$3)", [id, version, JSON.stringify({ category: word, kind: "content", title: "Idea", body: "Text", published: true, ...d })]);
    const seen = () => as(s.owner.id, (q) => q("select title from playbook_items where category=$1 order by title", [word])); const draft = await save({ published: false }); expect(await seen()).toEqual([]); await save({}, draft, 1); expect(await seen()).toEqual([{ title: "Idea" }]);
    await expect(save({}, draft, 1)).rejects.toThrow(/EDIT_CONFLICT/); await expect(save({ body: " " })).rejects.toThrow(/PLAYBOOK_REQUIRED/); await expect(save({ kind: "secret" })).rejects.toThrow(/PLAYBOOK_REQUIRED/); await expect(save({}, null, 0, s.owner.id)).rejects.toThrow(/FORBIDDEN/); await expect(as(s.owner.id, (q) => q("update playbook_items set title='x'"))).rejects.toThrow(/permission denied/); await expect(call(s.owner.id, "admin_delete_playbook($1)", [draft])).rejects.toThrow(/FORBIDDEN/);
    await expect(save({ kind: "benchmark" })).rejects.toThrow(/PLAYBOOK_SOURCE/); await expect(save({ kind: "benchmark", source: "Survey", source_date: "2999-01-01" })).rejects.toThrow(/PLAYBOOK_SOURCE/); await save({ kind: "benchmark", title: "Figure", source: "Survey", source_date: "2026-01-01" }); await expect(sql("insert into playbook_items (kind, title, body, is_published) values ('benchmark','x','y',true)")).rejects.toThrow(/playbook_benchmark_source/);
    await save({ kind: "compliance", title: "Careful", body: "Show the number." }); const told = await one("select app.guidance_for($1)", [word]); expect(told.at(-1)).toEqual({ title: "Careful", text: "Show the number." }); expect(told.some((g: Row) => g.title === "Idea")).toBe(false); expect((await one("select app.guidance_for('')")).some((g: Row) => g.title === "Only message people who agreed")).toBe(false);
    await call(content.id, "admin_delete_playbook($1)", [draft]); expect(await seen()).toEqual([{ title: "Careful" }, { title: "Figure" }]); await sql("delete from playbook_items where category=$1", [word]);
  });
  it("only people who look after the system see its health", async () => {
    const admin = await staff("ai_infra_admin"), help = await staff("support_executive"); const h = await call(admin.id, "admin_system()"); expect(h.jobs.waiting).toBeGreaterThanOrEqual(0); expect(h.database_bytes).toBeGreaterThan(0); await expect(call(help.id, "admin_system()")).rejects.toThrow(/FORBIDDEN/); await expect(call(help.id, "admin_template_use()")).rejects.toThrow(/FORBIDDEN/);
    expect(await call((await staff()).id, "admin_template_use()")).toBeTypeOf("object");
  });
});

describe("the same poster in other sizes", () => {
  const size = (user: string, id: string, version: string | null, format = "instagram_story") => as(user, (q) => q("select make_poster_size($1,$2,$3,'Diwali offer (Story)',$4) id", [id, version, format, doc()])).then((r) => r[0]!.id as string);

  it("makes one of each size, free, and makes it again in place", async () => {
    const s = await ready(); const before = await quota(s.tenant); const child = await size(s.owner.id, s.id, s.current); const made = await design(child);
    expect(made).toMatchObject({ size_of: s.id, size_version_id: s.current, format: "instagram_story", status: "draft", brand_id: s.brand }); expect(await quota(s.tenant)).toEqual(before);
    await as(s.owner.id, (q) => q("select submit_design($1,$2,'')", [child, made.current_version_id])); const approval = await one("select id from approvals where entity_id=$1", [child]); await as(s.owner.id, (q) => q("select decide_approval($1,true,'')", [approval]));
    const next = await as(s.owner.id, (q) => q("select save_design_version($1,$2,$3) id", [s.id, s.current, doc()])).then((r) => r[0]!.id as string);
    expect(await size(s.owner.id, s.id, next)).toBe(child);
    // The approved file stays the approved file.
    expect(await design(child)).toMatchObject({ status: "draft", size_version_id: next, approved_version_id: made.current_version_id }); expect(await one("select count(*) from design_versions where design_id=$1", [child])).toBe(2);
  });
  it("counts as one poster in reports", async () => {
    const s = await ready(); await size(s.owner.id, s.id, s.current);
    expect((await one("select app.report_totals($1,$2,current_date-1,current_date+1)", [s.tenant, [s.brand]]) as Row).posters).toBe(1);
  });
  it("refuses an old version, its own size, a size of a size, and people who can't edit", async () => {
    const s = await ready(); const other = await studio(); const viewer = await addMember(s.tenant, s.owner.id, "viewer");
    await expect(size(s.owner.id, s.id, randomUUID())).rejects.toThrow(/EDIT_CONFLICT/); await expect(size(s.owner.id, s.id, s.current, "instagram_square")).rejects.toThrow(/INVALID_SIZE/);
    await expect(size(viewer.id, s.id, s.current)).rejects.toThrow(/no_permission/); await expect(size(other.owner.id, s.id, s.current)).rejects.toThrow(/NOT_FOUND/);
    const child = await size(s.owner.id, s.id, s.current); await expect(size(s.owner.id, child, (await design(child)).current_version_id as string, "a4")).rejects.toThrow(/INVALID_SIZE/);
    await as(s.owner.id, (q) => q("select archive_design($1)", [child])); expect(await size(s.owner.id, s.id, s.current)).not.toBe(child);
    await sql("update tenants set status='suspended' where id=$1", [s.tenant]); await expect(size(s.owner.id, s.id, s.current)).rejects.toThrow(/FORBIDDEN|FEATURE_LOCKED/);
  });
  it("two people pressing at once get one size", async () => {
    const s = await ready(); const r = await Promise.all([size(s.owner.id, s.id, s.current), size(s.owner.id, s.id, s.current)]); expect(r[0]).toBe(r[1]);
  });
});
