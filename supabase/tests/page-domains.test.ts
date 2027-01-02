import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addBrand, as, company, one, pool, sql, staff } from "./helpers";
afterAll(() => pool.end());
const call = (user: string | null, f: string, p: unknown[] = []) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
const grant = (t: string, key: string, n: number | null) => sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, is_unlimited, limit_value, reason) values ($1,$2,$3,false,$4,'Test') on conflict (tenant_id, feature_key) do update set is_enabled=excluded.is_enabled, limit_value=excluded.limit_value", [t, key, n !== 0, n]);
async function shop(limit = 3) {
  const c = await company("professional"), brand = await addBrand(c.owner.id, c.tenant); await grant(c.tenant, "custom_domains", limit);
  const page = async (b = brand) => { const slug = `d-${randomUUID()}`.slice(0, 40).replace(/-$/, ""), id = (await call(c.owner.id, "create_landing_page($1,$2,'Offer',$3,$4)", [c.tenant, b, slug, JSON.stringify({ sections: [{ type: "hero", heading: "Offer" }] })])) as string; await call(c.owner.id, "publish_landing_page($1,1,false)", [id]); return { id, slug }; };
  return { user: c.owner.id, tenant: c.tenant, brand, page, add: (host: string, home: string | null = null) => call(c.owner.id, "add_page_domain($1,$2,$3,$4)", [c.tenant, brand, host, home]) as Promise<string> };
}
const name = () => `offers.s${randomUUID().slice(0, 8)}.test`;
const state = (id: string) => one("select status from page_domains where id=$1", [id]);
const prove = (id: string, found = true) => one("select page_domain_checked($1,$2)", [id, found]);
const at = (host: string, path = "") => one("select get_page_at($1,$2)", [host, path]);
describe("a company’s own web address", () => {
  it("takes only real names that could be theirs, within the plan", async () => {
    const s = await shop(2); for (const [h, e] of [["shop", /INVALID_ADDRESS/], ["10.0.0.1", /INVALID_ADDRESS/], ["a b.shop.test", /INVALID_ADDRESS/], ["-x.shop.test", /INVALID_ADDRESS/], ["shop.test", /ADDRESS_NEEDS_PART/], ["ai.vorynto.com", /ADDRESS_RESERVED/], ["x.vercel.app", /ADDRESS_RESERVED/], ["a.b.localhost", /ADDRESS_RESERVED/]] as const) await expect(s.add(h), h).rejects.toThrow(e);
    const h = name(), id = await s.add(` ${h.toUpperCase()}. `); expect(await one("select host from page_domains where id=$1", [id])).toBe(h); await expect(s.add(h)).rejects.toThrow(/ADDRESS_EXISTS/); await s.add(name()); await expect(s.add(name())).rejects.toThrow(/LIMIT_REACHED:custom_domains/);
    await grant(s.tenant, "custom_domains", 0); await expect(s.add(name())).rejects.toThrow(/FEATURE_LOCKED/);
  });
  it("shows nothing until it is proven and connected, and then only that brand’s live pages", async () => {
    const s = await shop(), p = await s.page(), two = await s.page(), other = await (await shop()).page(), h = name(), id = await s.add(h, p.id), admin = await staff("platform_admin");
    expect(await at(h)).toBeNull(); expect(await prove(id, false)).toBe("waiting"); expect(await prove(id)).toBe("proven"); expect(await at(h)).toBeNull();
    await sql("select page_domain_hosted($1,false)", [id]); expect(await one("select count(*) from email_outbox where template='page_address_ready' and payload->>'host'=$1 and recipient=(select email from profiles where id=$2)", [h, admin.id])).toBe(1); expect(await state(id)).toBe("proven");
    await call(admin.id, "admin_page_domain($1,'connected','')", [id]); expect(await state(id)).toBe("on"); expect((await one("select get_landing_page($1)", [p.slug])).address).toBeNull();
    expect(await at(h)).toBe(p.slug); expect(await at(h.toUpperCase(), two.slug)).toBe(two.slug); expect(await at(h, other.slug)).toBeNull(); expect(await at("other.test", p.slug)).toBeNull();
    expect((await one("select get_landing_page($1)", [p.slug])).address).toBe(`https://${h}/`); expect((await one("select get_landing_page($1)", [two.slug])).address).toBe(`https://${h}/${two.slug}`); expect((await one("select get_landing_page($1)", [other.slug])).address).toBeNull();
    const b2 = await addBrand(s.user, s.tenant), third = await s.page(b2); expect(await at(h, third.slug)).toBeNull(); await expect(call(s.user, "set_page_domain_home($1,$2)", [id, third.id])).rejects.toThrow(/NOT_FOUND/);
    await call(s.user, "set_page_domain_home($1,null)", [id]); expect(await at(h)).toBeNull(); await call(s.user, "set_page_domain_home($1,$2)", [id, two.id]); await call(s.user, "delete_landing_page($1)", [two.id]); expect(await at(h)).toBeNull(); expect(await state(id)).toBe("on");
    await grant(s.tenant, "custom_domains", 0); expect(await at(h, p.slug)).toBeNull(); expect((await one("select get_landing_page($1)", [p.slug]))).toMatchObject({ live: true, address: null });
  });
  it("goes to whoever proves it last, and tells the one who lost it", async () => {
    const a = await shop(), b = await shop(), h = name(), x = await a.add(h), y = await b.add(h); await prove(x); await sql("select page_domain_hosted($1,true)", [x]); await prove(y); expect([await state(x), await state(y)]).toEqual(["lost", "proven"]);
    expect(await one("select count(*) from notifications where tenant_id=$1 and event='page_address_off'", [a.tenant])).toBe(1); await sql("select page_domain_hosted($1,true)", [y]);
    await Promise.all([prove(x), prove(x)]); expect([await state(x), await state(y)]).toEqual(["proven", "lost"]); expect(await one("select count(*) from page_domains where host=$1 and status in ('proven','on')", [h])).toBe(1);
  });
  it("can be stopped by staff, and a stopped name can’t be taken over or removed", async () => {
    const a = await shop(), b = await shop(), h = name(), x = await a.add(h), y = await b.add(h), s = await staff("support_executive"), act = (u: string, what: string, why = "It copies a bank’s website") => call(u, "admin_page_domain($1,$2,$3)", [x, what, why]);
    await prove(x); await act(s.id, "connected"); await expect(act(s.id, "stop", "no")).rejects.toThrow(/REASON_REQUIRED/); await expect(act(s.id, "allow")).rejects.toThrow(/INVALID_INPUT/); await expect(act(a.user, "allow")).rejects.toThrow(/FORBIDDEN/); await act(s.id, "stop");
    expect(await at(h)).toBeNull(); await expect(prove(y)).rejects.toThrow(/ADDRESS_BLOCKED/); await expect(call(a.user, "remove_page_domain($1)", [x])).rejects.toThrow(/ADDRESS_BLOCKED/); await act(s.id, "allow"); expect(await state(x)).toBe("proven");
    expect(await call(a.user, "remove_page_domain($1)", [x])).toMatchObject({ host: h, hosted: true }); expect(await state(x)).toBe("removed"); expect(((await call(s.id, "admin_page_domains()")) as { id: string; status: string }[]).find((d) => d.id === x)!.status).toBe("removed"); await act(s.id, "cleared"); expect(await state(x)).toBeUndefined();
  });
  it("can’t be proven or changed by anyone it isn’t for", async () => {
    const a = await shop(), b = await shop(), id = await a.add(name()); for (const f of ["page_domain_checked($1,true)", "page_domain_hosted($1,true)"]) await expect(call(a.user, f, [id])).rejects.toThrow(/permission denied/); await expect(as(a.user, (q) => q("update page_domains set status='on' where id=$1", [id]))).rejects.toThrow(/permission denied/);
    for (const f of ["check_page_domain($1)", "remove_page_domain($1)", "set_page_domain_home($1,null)"]) await expect(call(b.user, f, [id])).rejects.toThrow(/NOT_FOUND/); await expect(call(b.user, "admin_page_domains()")).rejects.toThrow(/FORBIDDEN/);
    expect(await call(a.user, "check_page_domain($1)", [id])).toMatchObject({ id, token: expect.stringMatching(/^[0-9a-f]{32}$/) }); await expect(call(a.user, "check_page_domain($1)", [id])).rejects.toThrow(/TRY_AGAIN_SOON/);
  });
});
