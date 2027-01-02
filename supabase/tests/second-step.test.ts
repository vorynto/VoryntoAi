import { afterAll, describe, expect, it } from "vitest";
import { addMember, as, company, newUser, one, pool, sql, staff } from "./helpers";
afterAll(() => pool.end());
/** A request the way the API sends it, with the gate that runs first. aal2 means the second step was passed. */
async function ask(user: string, q: string, p: unknown[] = [], aal = "aal1", gate = true) {
  const c = await pool.connect();
  try { await c.query("begin"); await c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: user, role: "authenticated", aal })]); await c.query("set local role authenticated"); if (gate) await c.query("select second_step_gate()"); const r = (await c.query(q, p)).rows; await c.query("commit"); return r; }
  catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}
const enrol = (user: string, status = "verified") => sql("insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) values (gen_random_uuid(),$1,'App','totp',$2,now(),now(),'x')", [user, status]);
describe("second sign-in step", () => {
  it("is wired in front of every request, and open to visitors", async () => {
    expect(String(await one("select rolconfig from pg_roles where rolname='authenticator'"))).toContain("pgrst.db_pre_request=public.second_step_gate");
    expect(await as(null, (q) => q("select second_step_gate()"))).toHaveLength(1);
  });
  it("refuses someone who has set it up until they pass it", async () => {
    const { owner, tenant } = await company(), q = "select id from tenants where id=$1"; expect(await ask(owner.id, q, [tenant])).toHaveLength(1);
    await enrol(owner.id, "unverified"); expect(await ask(owner.id, q, [tenant])).toHaveLength(1);
    await enrol2(owner.id); await expect(ask(owner.id, q, [tenant])).rejects.toThrow(/SECOND_STEP_NEEDED/); expect(await ask(owner.id, q, [tenant], "aal2")).toHaveLength(1);
  });
  it("gives recovery codes once, and each works once for one person", async () => {
    const u = await newUser(), other = await newUser(); await expect(ask(u.id, "select make_recovery_codes()", [], "aal2")).rejects.toThrow(/SECOND_STEP_FIRST/); await enrol(u.id); await expect(ask(u.id, "select make_recovery_codes()", [], "aal1", false)).rejects.toThrow(/SECOND_STEP_FIRST/);
    const codes = (await ask(u.id, "select make_recovery_codes() c", [], "aal2"))[0]!.c as string[]; expect(new Set(codes).size).toBe(8); expect(codes[0]).toMatch(/^[0-9a-f]{4}(-[0-9a-f]{4}){2}$/); expect((await sql("select code_hash from recovery_codes where user_id=$1", [u.id])).map((r) => r.code_hash)).not.toContain(codes[0]!.replaceAll("-", ""));
    const use = (who: string, c: string) => one("select use_recovery_code($1,$2)", [who, c]); expect(await use(other.id, codes[0]!)).toBe(false); expect(await use(u.id, codes[0]!.toUpperCase().replaceAll("-", " "))).toBe(true); expect(await use(u.id, codes[0]!)).toBe(false); expect(await use(u.id, "")).toBe(false);
    await ask(u.id, "select make_recovery_codes()", [], "aal2"); expect(await use(u.id, codes[1]!)).toBe(false);
    await expect(ask(u.id, "select use_recovery_code($1,$2)", [u.id, codes[1]], "aal2")).rejects.toThrow(/permission denied/); await expect(ask(u.id, "select * from recovery_codes", [], "aal2")).rejects.toThrow(/permission denied/); await expect(ask(u.id, "select forget_recovery_codes()", [], "aal2")).rejects.toThrow(/SECOND_STEP_FIRST/);
    await sql("delete from auth.mfa_factors where user_id=$1", [u.id]); await ask(u.id, "select forget_recovery_codes()"); expect(await one("select count(*) from recovery_codes where user_id=$1", [u.id])).toBe(0);
  });
  it("lets a company ask it of everyone, without locking out whoever turns it on", async () => {
    const { owner, tenant } = await company("growth"), m = await addMember(tenant, owner.id, "viewer"), rule = (u: string, on: boolean, aal: string) => ask(u, "select set_second_step_rule($1,$2)", [tenant, on], aal);
    await expect(rule(owner.id, true, "aal1")).rejects.toThrow(/SECOND_STEP_FIRST/); await expect(rule(m.id, true, "aal2")).rejects.toThrow(/FORBIDDEN/); await rule(owner.id, true, "aal2");
    expect(await ask(m.id, "select id from tenants where id=$1", [tenant])).toEqual([]); expect(await ask(m.id, "select id from brands where tenant_id=$1", [tenant])).toEqual([]);
    const s = (await ask(m.id, "select second_step_state() s"))[0]!.s; expect(s.workspaces.map((w: { slug: string }) => w.slug)).toEqual([await one("select slug from tenants where id=$1", [tenant])]); expect((await ask(m.id, "select second_step_state() s", [], "aal2"))[0]!.s.workspaces).toEqual([]); expect(await ask(m.id, "select id from tenants where id=$1", [tenant], "aal2")).toHaveLength(1);
  });
  it("can be asked of Vorynto’s own staff", async () => {
    const s = await staff(), set = (on: unknown, aal = "aal2") => ask(s.id, "select admin_save_setting('security',$1)", [JSON.stringify({ staff_second_step: on })], aal); await expect(set(true, "aal1")).rejects.toThrow(/SECOND_STEP_FIRST/); await expect(set("yes")).rejects.toThrow(/INVALID_SETTING/);
    // Other tests use staff at the same time, so the setting is changed and read inside one transaction that is undone.
    const c = await pool.connect(); try { await c.query("begin"); await c.query("update platform_settings set value='{\"staff_second_step\":true}' where key='security'"); const as = (aal: string) => c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: s.id, role: "authenticated", aal })]); const can = async () => (await c.query("select app.platform_can('companies.view') ok, second_step_state()->>'staff' staff")).rows[0];
      await as("aal1"); expect(await can()).toEqual({ ok: false, staff: "true" }); await as("aal2"); expect(await can()).toEqual({ ok: true, staff: "false" }); } finally { await c.query("rollback"); c.release(); }
  });
});
const enrol2 = (user: string) => sql("update auth.mfa_factors set status='verified' where user_id=$1", [user]);
