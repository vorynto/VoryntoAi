import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
const allow = (t: string, on = true) => sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'white_label',$2,'test') on conflict (tenant_id, feature_key) do update set is_enabled = excluded.is_enabled", [t, on]);
const save = (user: string, t: string, name = "Kaveri Hub", logo: string | null = null, on = true, colour = "#AA3300") => as(user, (q) => q("select save_look($1,$2,$3,$4,$5) old", [t, name, colour, logo, on])).then((r) => r[0]!.old as string | null);
const look = (user: string, t: string) => as(user, (q) => q("select workspace_look($1) l", [t])).then((r) => r[0]!.l as object | null);

it("a company’s own branding shows only to its people, while it is on and in the plan", async () => {
  const c = await company("growth"), other = await company("growth"), mate = await addMember(c.tenant, c.owner.id, "content_writer"), slug = await one("select slug from tenants where id=$1", [c.tenant]); await allow(c.tenant, false); await expect(save(c.owner.id, c.tenant)).rejects.toThrow(/FEATURE_LOCKED/); await allow(c.tenant);
  await expect(save(mate.id, c.tenant)).rejects.toThrow(/FORBIDDEN/); await expect(save(other.owner.id, c.tenant)).rejects.toThrow(/FORBIDDEN|NOT_A_MEMBER|NOT_FOUND/); expect(await save(c.owner.id, c.tenant)).toBeNull();
  expect(await look(mate.id, c.tenant)).toEqual({ name: "Kaveri Hub", colour: "#aa3300", logo: null }); expect(await look(other.owner.id, c.tenant)).toBeNull(); expect(await one("select mail_name($1)", [slug])).toBe("Kaveri Hub"); expect(await as(mate.id, (q) => q("select 1 from tenant_looks"))).toHaveLength(0);
  await save(c.owner.id, c.tenant, "Kaveri Hub", null, false); expect(await look(mate.id, c.tenant)).toBeNull(); expect(await one("select mail_name($1)", [slug])).toBeNull(); await save(c.owner.id, c.tenant); await allow(c.tenant, false); expect(await look(mate.id, c.tenant)).toBeNull(); expect(await one("select mail_name($1)", [slug])).toBeNull(); expect(await one("select name from tenant_looks where tenant_id=$1", [c.tenant])).toBe("Kaveri Hub");
});
it("keeps only a logo of its own, and says which old file can go", async () => {
  const c = await company("growth"), file = (t = c.tenant) => `${t}/look/${randomUUID()}.png`, a = file(), b = file(); await allow(c.tenant); await save(c.owner.id, c.tenant, "Kaveri", a); expect(await save(c.owner.id, c.tenant, "Kaveri")).toBeNull(); expect(await one("select logo_path from tenant_looks where tenant_id=$1", [c.tenant])).toBe(a); expect(await save(c.owner.id, c.tenant, "Kaveri", b)).toBe(a); expect(await save(c.owner.id, c.tenant, "Kaveri", "")).toBe(b);
  for (const bad of [file(randomUUID()), `${c.tenant}/other.png`, `${c.tenant}/look/../x.png`]) await expect(save(c.owner.id, c.tenant, "Kaveri", bad)).rejects.toThrow(/INVALID_LOOK/); await expect(save(c.owner.id, c.tenant, "K")).rejects.toThrow(/LOOK_NAME/); await expect(save(c.owner.id, c.tenant, 'A" <x>')).rejects.toThrow(/LOOK_NAME/); await expect(save(c.owner.id, c.tenant, "Kaveri", null, true, "red")).rejects.toThrow(/INVALID_LOOK/);
});
it("an invitation says which workspace it is for, so it can carry the company’s name", async () => {
  const c = await company("growth"), role = await one("select id from roles where tenant_id=$1 and key='content_writer'", [c.tenant]), to = `${randomUUID()}@example.test`; await as(c.owner.id, (q) => q("select invite_member($1,$2,$3)", [c.tenant, to, role])); expect(await one("select payload->>'slug' from email_outbox where recipient=$1", [to])).toBe(await one("select slug from tenants where id=$1", [c.tenant]));
});
