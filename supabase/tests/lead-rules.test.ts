import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, one, pool, sql } from "./helpers";
afterAll(() => pool.end());
const call = (user: string, f: string, p: unknown[]) => as(user, (q) => q(`select ${f} r`, p)).then((r) => r[0]?.r);
const mobile = () => `9${Math.floor(1e8 + Math.random() * 8.9e8)}`;
async function desk() { const c = await company("growth"), user = c.owner.id; return { ...c, user, brand: await addBrand(user, c.tenant), priya: (await addMember(c.tenant, user, "sales_executive")).id, arun: (await addMember(c.tenant, user, "sales_executive")).id }; }
type S = Awaited<ReturnType<typeof desk>>; type R = { name?: string; brand?: string; sources?: string[]; cities?: string[]; interests?: string[]; campaigns?: string[]; on?: boolean };
const rule = (s: S, r: R, people: (string | null)[], id: string | null = null, who = s.user) => call(who, "save_lead_rule($1,$2,$3,$4)", [s.tenant, id, JSON.stringify({ name: "Rule", ...r }), people]) as Promise<string>;
const turns = (s: S, people: string[]) => call(s.user, "set_lead_rotation($1,$2)", [s.tenant, people]);
const test = (s: S, source: string, lead: object, who = s.user) => call(who, "test_lead_rules($1,$2,$3,$4)", [s.tenant, s.brand, source, JSON.stringify(lead)]) as Promise<{ rule: string | null; to: string | null }>;
const form = async (s: S, to: string | null = null) => one("select token from lead_forms where id=$1", [await call(s.user, "save_lead_form($1,null,$2,'Visit','','{}','',$3,true)", [s.tenant, s.brand, to])]) as Promise<string>;
const send = async (s: S, t: string, l: object, utm = {}) => { const phone = mobile(); expect(await one("select submit_lead_form($1,$2,'','Yes',$3)", [t, JSON.stringify({ name: "Ravi", phone, ...l }), JSON.stringify(utm)])).toBe(true); return (await sql("select l.assigned_to, a.meta from leads l join lead_activities a on a.lead_id=l.id and a.kind='created' where l.tenant_id=$1 and l.phone=$2", [s.tenant, phone]))[0]!; };

describe("rules for new leads", () => {
  it("the first rule that fits decides, and the history says which", async () => {
    const s = await desk(); await turns(s, [s.user]); await rule(s, { name: "Chennai", cities: ["Chennai", "chennai ", "Tambaram"] }, [s.priya]); await rule(s, { name: "Villas", interests: ["villa"] }, [s.arun]); const t = await form(s);
    expect(await sql("select cities from lead_rules where name='Chennai' and tenant_id=$1", [s.tenant])).toEqual([{ cities: ["Chennai", "Tambaram"] }]);
    expect(await send(s, t, { city: "T. Nagar, CHENNAI", interest: "3 BHK villa" })).toMatchObject({ assigned_to: s.priya, meta: { form: "Visit", rule: "Chennai" } }); expect(await send(s, t, { city: "Madurai", interest: "Villa" })).toMatchObject({ assigned_to: s.arun, meta: { rule: "Villas" } });
    const other = await send(s, t, { city: "Chennaipatti", interest: "villas" }); expect(other.assigned_to).toBe(s.user); expect(other.meta).not.toHaveProperty("rule");
    const [, second] = await sql("select id from lead_rules where tenant_id=$1 order by position", [s.tenant]); await call(s.user, "move_lead_rule($1,true)", [second!.id]); expect((await send(s, t, { city: "Chennai", interest: "villa" })).assigned_to).toBe(s.arun);
    await call(s.user, "move_lead_rule($1,true)", [second!.id]); expect((await sql("select name, position from lead_rules where tenant_id=$1 order by position", [s.tenant]))).toEqual([{ name: "Villas", position: 1 }, { name: "Chennai", position: 2 }]);
    await rule(s, { name: "Villas", interests: ["villa"], on: false }, [s.arun], second!.id); expect((await send(s, t, { city: "Chennai", interest: "villa" })).assigned_to).toBe(s.priya); await call(s.user, "delete_lead_rule($1)", [second!.id]); expect(await one("select count(*) from lead_rule_people where rule_id=$1", [second!.id])).toBe(0);
  });
  it("every condition has to fit, people take turns, and someone who left is passed over", async () => {
    const s = await desk(); await turns(s, [s.user]); await rule(s, { name: "Diwali from the form", sources: ["form"], campaigns: ["diwali"] }, [s.priya, s.arun]); const t = await form(s), utm = { utm_campaign: "diwali-offer" };
    const got = [await send(s, t, {}, utm), await send(s, t, {}, utm), await send(s, t, {}, utm), await send(s, t, {}, utm)].map((x) => x.assigned_to); expect(got.slice(0, 2).sort()).toEqual([s.priya, s.arun].sort()); expect(got.slice(2)).toEqual(got.slice(0, 2)); expect((await send(s, t, {})).assigned_to).toBe(s.user);
    expect(await test(s, "walk_in", { campaign: "diwali" })).toEqual({ rule: null, to: s.user });
    await sql("update tenant_memberships set status='disabled' where user_id=$1", [s.priya]); expect([await send(s, t, {}, utm), await send(s, t, {}, utm)].map((x) => x.assigned_to)).toEqual([s.arun, s.arun]);
    await sql("update tenant_memberships set status='disabled' where user_id=$1", [s.arun]); expect((await send(s, t, {}, utm)).assigned_to).toBe(s.user);
  });
  it("a person chosen on the form comes first, and brands keep to themselves", async () => {
    const s = await desk(), other = await addBrand(s.user, s.tenant); await rule(s, { name: "Everything", brand: s.brand }, [s.priya]); expect((await send(s, await form(s, s.arun), {})).assigned_to).toBe(s.arun); expect((await send(s, await form(s), {})).assigned_to).toBe(s.priya);
    const only = (await addMember(s.tenant, s.user, "sales_executive", [other])).id; await expect(rule(s, { brand: s.brand }, [only])).rejects.toThrow(/INVALID_ASSIGNEE/); await rule(s, { name: "First", cities: ["Salem"] }, [only, s.arun]); await sql("update lead_rules set position=0 where tenant_id=$1 and name='First'", [s.tenant]);
    for (let i = 0; i < 2; i++) expect((await send(s, await form(s), { city: "Salem" })).assigned_to).toBe(s.arun);
  });
  it("connections, WhatsApp chats and shared-out imports follow the rules too", async () => {
    const s = await desk(); await rule(s, { name: "WhatsApp", sources: ["whatsapp"] }, [s.arun]); await rule(s, { name: "Salem", cities: ["Salem"] }, [s.priya]);
    const src = await call(s.user, "save_lead_source($1,null,$2,'api','Our site',null,true)", [s.tenant, s.brand]), phone = mobile(); expect(await one("select receive_lead($1,'api',$2,'a1',$3,'website','','',false)", [src.id, src.key, JSON.stringify({ name: "Asha", phone, city: "Salem" })])).toBe("ok");
    expect((await sql("select l.assigned_to, a.meta->>'rule' rule from leads l join lead_activities a on a.lead_id=l.id where l.phone=$1", [phone]))[0]).toEqual({ assigned_to: s.priya, rule: "Salem" });
    const number = await one("insert into whatsapp_numbers (tenant_id, brand_id, kind, name, phone, phone_number_id) values ($1,$2,'cloud','Shop',$3,$3) returning id", [s.tenant, s.brand, `91${mobile()}`]), chat = await one("insert into whatsapp_chats (tenant_id, brand_id, number_id, name, phone) values ($1,$2,$3,'Kumar',$4) returning id", [s.tenant, s.brand, number, `91${mobile()}`]), from = await one("select app.chat_lead($1)", [chat]);
    expect((await sql("select l.assigned_to, a.meta from leads l join lead_activities a on a.lead_id=l.id where l.id=$1", [from]))[0]).toEqual({ assigned_to: s.arun, meta: { source: "whatsapp", rule: "WhatsApp" } });
    const load = (share: boolean, city: string) => { const p = mobile(); return call(s.user, "import_leads($1,$2,$3,'event','unknown',$4)", [s.tenant, s.brand, JSON.stringify([{ name: "I", phone: p, city }]), share]).then(() => one("select assigned_to from leads where phone=$1", [p])); }; expect(await load(true, "Salem")).toBe(s.priya); expect(await load(false, "Salem")).toBeNull(); expect(await load(true, "Erode")).toBeNull();
  });
  it("trying a rule changes nothing", async () => {
    const s = await desk(); await rule(s, { name: "Salem", cities: ["Salem"] }, [s.priya, s.arun]); const a = await test(s, "form", { city: "salem" }); expect(a.rule).toBe("Salem"); expect(await test(s, "form", { city: "salem" })).toEqual(a); expect(await one("select count(*) from lead_rule_people where last_assigned_at is not null and tenant_id=$1", [s.tenant])).toBe(0); expect(await one("select count(*) from leads where tenant_id=$1", [s.tenant])).toBe(0);
  });
  it("refuses a rule that says nothing, and people who may not manage leads", async () => {
    const s = await desk(); await expect(rule(s, {}, [s.priya])).rejects.toThrow(/LEAD_RULE_EMPTY/); await expect(rule(s, { cities: [" ", "--"] }, [s.priya])).rejects.toThrow(/LEAD_RULE_EMPTY/); await expect(rule(s, { cities: ["x"] }, [])).rejects.toThrow(/LEAD_RULE_PEOPLE/); await expect(rule(s, { name: " ", cities: ["x"] }, [s.priya])).rejects.toThrow(/LEAD_RULE_NAME/);
    await expect(rule(s, { sources: ["fax"] }, [s.priya])).rejects.toThrow(/check constraint/); await expect(rule(s, { cities: ["x".repeat(121)] }, [s.priya])).rejects.toThrow(/LEAD_RULE_WORDS/); const viewer = (await addMember(s.tenant, s.user, "viewer")).id; await expect(rule(s, { cities: ["x"] }, [viewer])).rejects.toThrow(/INVALID_ASSIGNEE/);
    const id = await rule(s, { cities: ["x"] }, [s.priya]); await expect(rule(s, { cities: ["x"] }, [s.priya], null, s.priya)).rejects.toThrow(/FORBIDDEN/); for (const f of ["move_lead_rule($1,true)", "delete_lead_rule($1)"]) await expect(call(s.priya, f, [id])).rejects.toThrow(/FORBIDDEN/); await expect(test(s, "form", {}, s.priya)).rejects.toThrow(/FORBIDDEN/);
    expect(await as(s.priya, (q) => q("select id from lead_rules"))).toEqual([]); expect(await as(s.priya, (q) => q("select rule_id from lead_rule_people"))).toEqual([]); expect(await as(s.user, (q) => q("select rule_id from lead_rule_people where tenant_id=$1", [s.tenant]))).toHaveLength(1);
  });
  it("a big import with fifty rules stays inside the time limit", async () => {
    const s = await desk(); for (let i = 0; i < 50; i++) await rule(s, { name: `R${i}`, cities: [`Town ${i}`, "Somewhere"], interests: ["plot"] }, [s.priya]); await expect(rule(s, { cities: ["x"] }, [s.priya])).rejects.toThrow(/TOO_MANY_LEAD_RULES/);
    const t = Date.now(); await call(s.user, "import_leads($1,$2,$3,'event','unknown',true)", [s.tenant, s.brand, JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({ name: `L${i}`, phone: `9${String(600000000 + i)}`, city: `Town ${i % 60}`, interest: "A plot" })))]); const took = Date.now() - t; console.info(`1000 rows, 50 rules: ${took} ms`); expect(took).toBeLessThan(7000); expect(await one("select count(*) from leads where tenant_id=$1 and assigned_to=$2", [s.tenant, s.priya])).toBeGreaterThan(800);
  });
});
