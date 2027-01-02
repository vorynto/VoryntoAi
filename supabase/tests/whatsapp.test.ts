import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, company, feature, one, pool, sql, staff, type Row } from "./helpers";

beforeAll(async () => { await sql("delete from ai_jobs"); await sql("update ai_providers set is_enabled=true, model='m' where key='local'"); });
afterAll(async () => { await sql("update ai_providers set is_enabled=false where key='local'"); await pool.end(); });

type Desk = { user: string; tenant: string; brand: string; number: string; meta: string };
/** A company with a practice number, or a real one that nothing is really sent from. */
async function desk(kind: "practice" | "cloud" = "practice", mode = "ai"): Promise<Desk> {
  const c = await company("growth"), user = c.owner.id, brand = await addBrand(user, c.tenant), meta = String(Math.floor(1e14 + Math.random() * 8e14));
  let number: string;
  if (kind === "practice") number = (await as(user, (q) => q("select start_whatsapp_practice($1,$2) id", [c.tenant, brand])))[0]!.id;
  else { const s = await staff("super_admin"); number = (await as(s.id, (q) => q("select admin_connect_whatsapp($1,$2,'Main','+91 98400 11111',$3,'1234567') id", [c.tenant, brand, meta])))[0]!.id; }
  await as(user, (q) => q("select save_whatsapp_number($1,'Main',true,$2,'I am an automated assistant.','A person will reply.',true)", [number, mode]));
  return { user, tenant: c.tenant, brand, number, meta };
}
const say = async (d: Desk, text: string, chat: string | null = null, user = d.user) => (await as(user, (q) => q("select write_as_customer($1,$2,'Meena',$3) id", [d.number, chat, text])))[0]!.id as string;
const phone = () => `9198${Math.floor(1e7 + Math.random() * 8e7)}`;
const receive = (d: Desk, from: string | null, text: string, o: { id?: string; kind?: string; at?: Date; contact?: string } = {}) => one("select receive_whatsapp($1,$2,$3,'Meena',$4,$5,$6,$7)", [d.meta, o.contact ?? null, from, o.id ?? `wamid.${randomUUID()}`, o.kind ?? "text", text, o.at ?? new Date()]);
const chat = async (id: string) => (await sql("select * from whatsapp_chats where id=$1", [id]))[0]!;
const chatOf = (d: Desk) => one("select id from whatsapp_chats where number_id=$1 order by created_at desc limit 1", [d.number]) as Promise<string>;
const messages = (id: string) => sql("select * from whatsapp_messages where chat_id=$1 order by id", [id]);
const send = async (id: string, body: string, user: string, o: { seen?: number; ai?: boolean; key?: string } = {}) => (await as(user, async (q) => q("select send_chat_reply($1,$2,$3,$4,$5) id", [id, body, o.seen ?? (await chat(id)).last_in_id, o.ai ?? false, o.key ?? randomUUID()])))[0]!.id as number;
/** Takes this chat's reply job, as the worker would. */
async function claim(id: string) { await sql("update ai_jobs set status='cancelled' where status='queued' and entity_id<>$1", [id]); await sql("update ai_jobs set run_after=now() where status='queued'"); return (await one("select claim_ai_job('test', 60)")) as Row | null; }
const answer = (j: Row, action: string, text: string, facts: string[] = [], made = "local") => one("select complete_chat_job($1,$2,$3,$4,$5,$6)", [j.id, j.token, action, text, facts, made]);
const fact = async (d: Desk, title: string, body: string, brand: string | null = null) => (await as(d.user, (q) => q("select save_fact($1,null,$2,'other',$3,$4,'') id", [d.tenant, brand, title, body])))[0]!.id as string;
const used = async (t: string, k: string) => { const f = await feature(t, k); return [f.consumed, f.reserved]; };
const outgoing = async () => (await one("select claim_whatsapp_message()")) as Row | null;
const clearOutgoing = () => sql("update whatsapp_messages set status='failed' where status in ('queued','sending')");

describe("the assistant", () => {
  it("answers from a saved fact, says it is automated once, and uses one credit", async () => {
    const d = await desk(), f = await fact(d, "Delivery", "Delivery costs ₹40"); await fact(d, "Parking", "Behind the shop");
    const id = await say(d, "How much is delivery?"), j = (await claim(id))!;
    expect(j).toMatchObject({ kind: "whatsapp.reply", chat: { messages: [{ from: "customer", text: "How much is delivery?" }], facts: [{ id: f, title: "Delivery" }] } }); expect(JSON.stringify(j)).not.toContain("Meena");
    expect(await answer(j, "answer", "Delivery costs ₹40.", [f])).toBe(true);
    expect(await messages(id)).toMatchObject([{ author: "customer" }, { author: "ai", body: "I am an automated assistant.\n\nDelivery costs ₹40.", fact_ids: [f], status: "delivered" }]); expect(await used(d.tenant, "ai_credits")).toEqual([1, 0]);
    await say(d, "And delivery to Adyar?", id); await answer((await claim(id))!, "answer", "It’s ₹40.", [f]); expect((await messages(id)).at(-1)!.body).toBe("It’s ₹40."); expect(await used(d.tenant, "whatsapp_conversations")).toEqual([0, 0]);
  });
  it("hands over instead of answering without a fact, and tells the customer and the team once", async () => {
    const d = await desk(), agent = await addMember(d.tenant, d.user, "support_executive"); const id = await say(d, "Do you sell bikes?"); await answer((await claim(id))!, "answer", "Yes, we do!");
    expect(await chat(id)).toMatchObject({ needs_person: true, reason: "unsure", waiting: true }); expect((await messages(id)).map((m) => [m.author, m.body])).toEqual([["customer", "Do you sell bikes?"], ["system", "A person will reply."]]);
    expect(await one("select count(*) from notifications where user_id=$1 and event='chat_needs_person'", [agent.id])).toBe(1);
    await say(d, "Hello?", id); expect((await messages(id)).filter((m) => m.author === "system")).toHaveLength(1); expect(await one("select count(*) from ai_jobs where entity_id=$1 and status='queued'", [id])).toBe(0);
  });
  it("won't use another company's fact, or another brand's", async () => {
    const d = await desk(), other = await desk(), stolen = await fact(other, "Delivery", "Free"), second = await fact(d, "Delivery", "Free", await addBrand(d.user, d.tenant, "Second"));
    const id = await say(d, "delivery?"), j = (await claim(id))!; expect(j.chat.facts).toEqual([]); await answer(j, "answer", "It’s free.", [stolen, second]); expect((await chat(id)).reason).toBe("unsure");
  });
  it("offers recent facts when the question shares no words with any", async () => { const d = await desk(), f = await fact(d, "Delivery", "₹40"); expect((await claim(await say(d, "டெலிவரி எவ்வளவு?")))!.chat.facts).toMatchObject([{ id: f }]); });
  it("drops an answer once the customer has written again, and answers everything together", async () => {
    const d = await desk(), f = await fact(d, "Delivery", "₹40"); const id = await say(d, "Delivery cost?"), j = (await claim(id))!; await say(d, "To Adyar", id);
    await answer(j, "answer", "₹40", [f]); expect((await messages(id)).map((m) => m.author)).toEqual(["customer", "customer"]);
    await say(d, "Please", id); expect(await one("select count(*) from ai_jobs where entity_id=$1 and status='queued'", [id])).toBe(1); await answer((await claim(id))!, "answer", "₹40", [f]); expect((await messages(id)).at(-1)!.author).toBe("ai");
  });
  it("only drafts when a person must send, and stays quiet when people answer", async () => {
    const d = await desk("practice", "assist"), f = await fact(d, "Delivery", "₹40"); const id = await say(d, "Delivery?"); await answer((await claim(id))!, "answer", "It’s ₹40.", [f]); expect(await chat(id)).toMatchObject({ draft: "It’s ₹40.", draft_facts: [f] }); expect(await messages(id)).toHaveLength(1);
    await send(id, "It’s ₹40 today.", d.user, { ai: true }); expect((await messages(id)).at(-1)).toMatchObject({ author: "person", with_ai: true, fact_ids: [f], user_id: d.user }); expect((await chat(id)).draft).toBe("");
    const h = await desk("practice", "human"); expect(await claim(await say(h, "Hi"))).toBeNull();
  });
  it("passes the chat on when no AI may be used, or the work fails", async () => {
    const d = await desk(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'ai_credits',true,0,'test')", [d.tenant]); expect((await chat(await say(d, "Hi"))).reason).toBe("no_ai");
    const e = await desk(), id = await say(e, "Hi"), j = (await claim(id))!; await one("select fail_ai_job($1,$2,'boom',false)", [j.id, j.token]); expect((await chat(id)).reason).toBe("failed"); expect(await used(e.tenant, "ai_credits")).toEqual([0, 0]);
  });
});

describe("what a customer can always do", () => {
  it("STOP ends everything, and is noted on the lead", async () => {
    const d = await desk("cloud"), from = phone(); await receive(d, from, "Hi"); const id = await chatOf(d); const lead = (await chat(id)).lead_id; expect(lead).toBeTruthy(); expect(await one("select source from leads where id=$1", [lead])).toBe("whatsapp");
    await receive(d, from, " Stop. "); expect((await chat(id)).opted_out_at).toBeTruthy(); expect(await one("select consent from leads where id=$1", [lead])).toBe("declined"); await expect(send(id, "Wait!", d.user)).rejects.toThrow(/OPTED_OUT/);
    await receive(d, from, "Where is my order?"); expect(await chat(id)).toMatchObject({ needs_person: true, reason: "opted_out" }); expect((await messages(id)).filter((m) => m.author !== "customer")).toEqual([]); await send(id, "On its way.", d.user);
    await receive(d, from, "START"); expect((await chat(id)).opted_out_at).toBeNull(); await clearOutgoing();
  });
  it("asking for a person, or sending a picture, reaches a person", async () => {
    const d = await desk(); expect((await chat(await say(d, "Talk to a person!"))).reason).toBe("asked"); const c = await desk("cloud"); await receive(c, phone(), "", { kind: "image" }); expect(await chat(await chatOf(c))).toMatchObject({ reason: "media", waiting: true, last_text: "[image]" }); await clearOutgoing();
  });
});

describe("people", () => {
  it("a reply takes over from the assistant until the chat is given back", async () => {
    const d = await desk(), id = await say(d, "Hi"); const key = randomUUID(); const m = await send(id, "Hello, I’m Ravi.", d.user, { key }); expect(await send(id, "Hello, I’m Ravi.", d.user, { key })).toBe(m); expect(await chat(id)).toMatchObject({ mode: "human", assigned_to: d.user, waiting: false });
    await sql("update ai_jobs set status='cancelled' where entity_id=$1", [id]); await say(d, "Thanks", id); expect(await claim(id)).toBeNull(); await as(d.user, (q) => q("select set_chat_mode($1,'ai')", [id])); await say(d, "One more thing", id); expect(await claim(id)).toBeTruthy();
    const a = await desk("practice", "assist"), other = await say(a, "Hi"); await expect(as(a.user, (q) => q("select set_chat_mode($1,'ai')", [other]))).rejects.toThrow(/ASSISTANT_NOT_ALLOWED/);
  });
  it("reads the newest message before replying", async () => { const d = await desk("practice", "human"), id = await say(d, "Hi"), seen = (await chat(id)).last_in_id; await say(d, "Cancel that", id); await expect(send(id, "Done", d.user, { seen })).rejects.toThrow(/CHAT_MOVED_ON/); });
  it("roles and brands decide who sees and answers", async () => {
    const d = await desk("practice", "human"), id = await say(d, "Hi"), second = await addBrand(d.user, d.tenant, "Second"); const agent = await addMember(d.tenant, d.user, "support_executive"), elsewhere = await addMember(d.tenant, d.user, "support_executive", [second]), writer = await addMember(d.tenant, d.user, "content_writer");
    const sees = async (u: string) => (await as(u, (q) => q("select id from whatsapp_chats"))).length + (await as(u, (q) => q("select id from whatsapp_messages"))).length; expect([await sees(agent.id), await sees(elsewhere.id), await sees(writer.id)]).toEqual([2, 0, 0]);
    await send(id, "Hello", agent.id); await expect(send(id, "Hello", elsewhere.id)).rejects.toThrow(/NOT_FOUND/); await expect(send(id, "Hello", writer.id)).rejects.toThrow(/FORBIDDEN/);
    await expect(as(d.user, (q) => q("select assign_chat($1,$2)", [id, elsewhere.id]))).rejects.toThrow(/INVALID_CHAT_ASSIGNEE/); await as(d.user, (q) => q("select assign_chat($1,null)", [id])); await as(d.user, (q) => q("select assign_chat($1,$2)", [id, agent.id])); expect(await one("select count(*) from notifications where user_id=$1 and event='chat_assigned'", [agent.id])).toBe(1);
    for (const f of [`delete_chat('${id}')`, `save_whatsapp_number('${d.number}','x',true,'ai','i','h',true)`, `save_quick_reply('${d.tenant}',null,'a','b')`]) await expect(as(agent.id, (q) => q(`select ${f}`)), f).rejects.toThrow(/FORBIDDEN/);
  });
  it("tags, notes, closing, quick replies and forgetting", async () => {
    const d = await desk("practice", "human"), id = await say(d, "Hi"), go = (f: string, p: unknown[] = []) => as(d.user, (q) => q(`select ${f} r`, p));
    await go("save_chat_tags($1,$2)", [id, ["VIP", " vip ", "chennai", ""]]); expect((await chat(id)).tags).toEqual(["chennai", "vip"]); await expect(go("save_chat_tags($1,$2)", [id, ["x".repeat(31)]])).rejects.toThrow(/INVALID_CHAT_TAGS/);
    await go("add_chat_note($1,'Prefers mornings')", [id]); expect((await messages(id)).at(-1)).toMatchObject({ author: "note" }); await go("close_chat($1,true)", [id]); expect(await chat(id)).toMatchObject({ status: "closed", waiting: false }); await say(d, "Hi again", id); expect((await chat(id)).status).toBe("open");
    const r = (await go("save_quick_reply($1,null,'Hours','9 to 6')", [d.tenant]))[0]!.r; await go("save_quick_reply($1,$2,'Hours','10 to 6')", [d.tenant, r]); expect(await as(d.user, (q) => q("select body from whatsapp_quick_replies"))).toEqual([{ body: "10 to 6" }]); expect(await as((await addMember(d.tenant, d.user, "content_writer")).id, (q) => q("select body from whatsapp_quick_replies"))).toEqual([]); await go("delete_quick_reply($1,$2)", [d.tenant, r]); expect(await one("select count(*) from whatsapp_quick_replies where tenant_id=$1", [d.tenant])).toBe(0);
    await expect(go("make_chat_lead($1)", [id])).rejects.toThrow(/PRACTICE_CHAT/); await go("delete_chat($1)", [id]); expect(await messages(id)).toEqual([]);
    await expect(go("save_whatsapp_number($1,'x',true,'ai',' ','',true)", [d.number])).rejects.toThrow(/INTRO_REQUIRED/);
  });
  it("a plan with WhatsApp but no Command Center can still save facts", async () => {
    const d = await desk(), off = (k: string) => sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,$2,false,'test')", [d.tenant, k]); await off("module.command_center"); await fact(d, "Delivery", "₹40"); await off("module.whatsapp"); await expect(fact(d, "Hours", "9 to 6")).rejects.toThrow(/FEATURE_LOCKED/); await expect(send(await one("select gen_random_uuid()"), "x", d.user, { seen: 1 })).rejects.toThrow(/NOT_FOUND/);
  });
  it("only a practice chat lets you write as the customer", async () => { await expect(say(await desk("cloud"), "Hi")).rejects.toThrow(/NOT_PRACTICE/); });
});

describe("a real number", () => {
  it("stores each message once, whatever Meta repeats, and finds the customer by phone or by id", async () => {
    const d = await desk("cloud", "human"), from = phone(), id = `wamid.${randomUUID()}`; expect(await Promise.all([receive(d, from, "Hi", { id }), receive(d, from, "Hi", { id }), receive(d, from, "Hi", { id })])).toEqual([true, true, true]); const c = await chatOf(d); expect(await messages(c)).toHaveLength(1);
    await receive(d, from, "Me", { contact: "IN.1" }); await receive(d, null, "Hidden number", { contact: "IN.1" }); expect(await messages(c)).toHaveLength(3); expect(await one("select count(*) from whatsapp_chats where number_id=$1", [d.number])).toBe(1); expect(await receive({ ...d, meta: "99999" }, from, "Hi")).toBe(false);
    await receive(d, null, "Hi", { contact: "IN.2" }); const hidden = await one("select id from whatsapp_chats where contact_id='IN.2' and number_id=$1", [d.number]); await expect(as(d.user, (q) => q("select make_chat_lead($1)", [hidden]))).rejects.toThrow(/CHAT_PHONE_HIDDEN/);
  });
  it("counts one conversation per 24 hours, and closes after them", async () => {
    const d = await desk("cloud", "human"), from = phone(); await receive(d, from, "Hi", { at: new Date(Date.now() - 60_000) }); const id = await chatOf(d); await send(id, "Hello", d.user); await send(id, "How can I help?", d.user); expect(await used(d.tenant, "whatsapp_conversations")).toEqual([1, 0]);
    await sql("update whatsapp_chats set last_in_at=now()-interval '25 hours', window_start=now()-interval '26 hours' where id=$1", [id]); await expect(send(id, "Still there?", d.user)).rejects.toThrow(/WINDOW_CLOSED/); await receive(d, from, "Yes"); await send(id, "Good", d.user); expect(await used(d.tenant, "whatsapp_conversations")).toEqual([2, 0]);
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'whatsapp_conversations',true,2,'test')", [d.tenant]); await receive(d, phone(), "Hi"); await expect(send(await chatOf(d), "Hello", d.user)).rejects.toThrow(/LIMIT_REACHED/); await clearOutgoing();
  });
  it("sends in order, retries what is safe, and never sends twice when unsure", async () => {
    await clearOutgoing(); const d = await desk("cloud", "human"), from = phone(); await receive(d, from, "Hi"); const id = await chatOf(d), first = await send(id, "One", d.user), second = await send(id, "Two", d.user);
    const out = `wamid.${randomUUID()}`, m = (await outgoing())!; expect(m).toMatchObject({ id: first, body: "One", phone: from, from: d.meta }); expect(await outgoing()).toBeNull();
    await sql("select finish_whatsapp_message($1,null,'busy',true)", [first]); expect(await outgoing()).toBeNull(); await sql("update whatsapp_messages set send_after=now() where id=$1", [first]); expect((await outgoing())!.id).toBe(first);
    await sql("select finish_whatsapp_message($1,$2,null,false)", [first, out]); await one("select whatsapp_delivery($1,'read',null)", [out]); await one("select whatsapp_delivery($1,'delivered',null)", [out]); expect(await one("select status from whatsapp_messages where id=$1", [first])).toBe("read");
    expect((await outgoing())!.id).toBe(second); await sql("update whatsapp_messages set send_after=now()-interval '3 minutes' where id=$1", [second]); expect(await outgoing()).toBeNull(); expect((await messages(id)).at(-1)).toMatchObject({ status: "failed", error: "unsure" }); expect((await chat(id)).reason).toBe("not_sent");
  });
  it("doesn't send what was waiting when the customer wrote STOP", async () => { await clearOutgoing(); const d = await desk("cloud", "human"), from = phone(); await receive(d, from, "Hi"); const id = await chatOf(d); await send(id, "Buy now", d.user); await receive(d, from, "STOP"); expect(await outgoing()).toBeNull(); expect((await messages(id)).find((m) => m.author === "person")).toMatchObject({ status: "failed" }); });
  it("is connected by staff only, once, and within the plan", async () => {
    const d = await desk("cloud"); await expect(as(d.user, (q) => q("select admin_connect_whatsapp($1,$2,'x','+919840011111','1234567','1234567')", [d.tenant, d.brand]))).rejects.toThrow(/FORBIDDEN/); const s = await staff("super_admin");
    await expect(as(s.id, (q) => q("select admin_connect_whatsapp($1,$2,'x','+919840011111',$3,'1234567')", [d.tenant, d.brand, d.meta]))).rejects.toThrow(/NUMBER_TAKEN/);
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'whatsapp_numbers',true,1,'test') on conflict (tenant_id, feature_key) do update set limit_value=1, is_enabled=true", [d.tenant]);
    await expect(as(s.id, (q) => q("select admin_connect_whatsapp($1,$2,'x','+919840011111','7654321','1234567')", [d.tenant, d.brand]))).rejects.toThrow(/LIMIT_REACHED/);
  });
});

describe("templates", () => {
  const save = async (d: Desk, o: { kind?: string; body?: string; samples?: string[]; footer?: string; id?: string; user?: string } = {}) => (await as(o.user ?? d.user, (q) => q("select save_whatsapp_template($1,$2,'Order ready!',$3,'en',$4,$5,$6) id", [d.number, o.id ?? null, o.kind ?? "utility", o.body ?? "Hi {{1}}, order {{2}} is ready.", o.samples ?? ["Asha", "A12"], o.footer ?? ""])))[0]!.id as string;
  const submit = (d: Desk, t: string) => as(d.user, (q) => q("select submit_whatsapp_template($1) s", [t])).then((r) => r[0]!.s as string);
  const row = async (t: string) => (await sql("select * from whatsapp_templates where id=$1", [t]))[0]!;
  const work = async (t: string) => { await sql("update whatsapp_templates set check_after=null where id<>$1", [t]); await sql("update whatsapp_templates set check_after=now() where id=$1", [t]); return (await one("select claim_whatsapp_template()")) as Row | null; };
  const finish = (t: string, outcome: string, id: string | null = null, status: string | null = null, category: string | null = null, reason: string | null = null) => sql("select finish_whatsapp_template($1,$2,$3,$4,$5,$6)", [t, outcome, id, status, category, reason]);
  const use = async (d: Desk, c: string, t: string, values = ["Meena", "B7"], key: string = randomUUID(), user = d.user) => (await as(user, (q) => q("select send_chat_template($1,$2,$3,$4) id", [c, t, values, key])))[0]!.id as number;
  const write = async (d: Desk, lead: string, t: string, values = ["Meena", "B7"], key: string = randomUUID(), user = d.user) => (await as(user, (q) => q("select send_lead_template($1,$2,$3,$4) id", [lead, t, values, key])))[0]!.id as string;
  const lead = (d: Desk, consent: string, key: string | null = phone()) => one("insert into leads (tenant_id, brand_id, stage_id, name, phone, phone_key, email, source, consent) select $1,$2,(select id from lead_stages where tenant_id=$1 order by sort_order limit 1),'Meena',coalesce('+'||$3::text,''),$3,'m@example.test','phone',$4 returning id", [d.tenant, d.brand, key, consent]) as Promise<string>;
  const ready = async (d: Desk, kind = "utility") => { const t = await save(d, { kind }); if ((await submit(d, t)) === "submitting") await finish(t, "known", `m${randomUUID()}`, "APPROVED"); return t; };
  it("must have a shape WhatsApp accepts", async () => {
    const d = await desk(); for (const [body, error] of [["", /TEMPLATE_BODY/], ["x".repeat(1025), /TEMPLATE_BODY/], ["Hi {{2}}, hello", /TEMPLATE_BLANKS/], ["Hi {{name}} there", /TEMPLATE_BLANKS/], ["{{1}} is ready", /TEMPLATE_BLANK_EDGE/], ["Hi {{1}}!", /TEMPLATE_BLANK_EDGE/], ["Hi {{1}} {{2}} there", /TEMPLATE_BLANK_EDGE/]] as const) await expect(save(d, { body, samples: ["a"] }), body.slice(0, 30)).rejects.toThrow(error);
    await expect(save(d, { samples: ["Asha"] })).rejects.toThrow(/TEMPLATE_VALUES/); await expect(save(d, { footer: "x".repeat(61) })).rejects.toThrow(/INVALID_INPUT/); const t = await save(d); expect((await row(t)).name).toMatch(/^order_ready_[0-9a-f]{10}$/); await save(d, { id: t, body: "Your shop opens at 9.", samples: [] });
    expect(await one("select app.template_text('A {{1}} b {{2}} c', array['{{2}}','x'])")).toBe("A {{2}} b x c");
    const viewer = await addMember(d.tenant, d.user, "support_executive"); await expect(save(d, { user: viewer.id })).rejects.toThrow(/FORBIDDEN/); await expect(save(d, { user: (await company()).owner.id })).rejects.toThrow(/NOT_FOUND/);
  });
  it("in practice, are approved at once and never leave or touch the lead", async () => {
    await clearOutgoing(); const d = await desk(), t = await save(d, { kind: "marketing", footer: "Kaveri" }), c = await say(d, "Hi"); await expect(use(d, c, t)).rejects.toThrow(/TEMPLATE_NOT_APPROVED/); expect(await submit(d, t)).toBe("approved"); await expect(save(d, { id: t })).rejects.toThrow(/TEMPLATE_FIXED/);
    const key = randomUUID(), m = await use(d, c, t, [" Meena\n K ", "B7"], key); expect(await use(d, c, t, ["x", "y"], key)).toBe(m); expect((await messages(c)).at(-1)).toMatchObject({ body: "Hi Meena K, order B7 is ready.\n\nKaveri", status: "delivered", author: "person" }); await expect(use(d, c, t)).rejects.toThrow(/TEMPLATE_TOO_SOON/);
    const l = await lead(d, "granted"), chatId = await write(d, l, t); expect(await chat(chatId)).toMatchObject({ lead_id: null, phone: null, last_in_at: null }); await say(d, "STOP", chatId); expect(await one("select consent from leads where id=$1", [l])).toBe("granted"); expect(await one("select count(*) from lead_activities where lead_id=$1", [l])).toBe(0); await expect(write(d, l, t)).rejects.toThrow(/OPTED_OUT/); expect(await outgoing()).toBeNull();
    for (const x of ["unknown", "declined"]) await expect(write(d, await lead(d, x), t)).rejects.toThrow(/TEMPLATE_NO_CONSENT/); await expect(write(d, await lead(d, "granted", null), t)).rejects.toThrow(/TEMPLATE_PHONE/);
  });
  it("go to Meta once, and follow what it says", async () => {
    const d = await desk("cloud", "human"), t = await save(d), id = `9${Date.now()}`; expect(await submit(d, t)).toBe("submitting"); const w = (await work(t))!; expect(w).toMatchObject({ id: t, do: "create", waba: "1234567", samples: ["Asha", "A12"] }); expect(await one("select claim_whatsapp_template()")).toBeNull(); await expect(as(d.user, (q) => q("select remove_whatsapp_template($1)", [t]))).rejects.toThrow(/TEMPLATE_BUSY/);
    await finish(t, "later", null, null, null, "unsure"); expect((await row(t)).status).toBe("submitting"); await finish(t, "known", id, "PENDING", "UTILITY"); expect(await row(t)).toMatchObject({ status: "pending", provider_id: id }); expect((await work(t))!.do).toBe("look");
    const news = (status: string, category = "", reason = "", waba = "1234567") => one("select whatsapp_template_news($1,$2,'n',$3,$4,$5)", [waba, id, status, category, reason]); expect(await news("APPROVED", "", "", "999999")).toBe(false); expect(await news("APPROVED", "MARKETING", "NONE")).toBe(true); expect(await row(t)).toMatchObject({ status: "approved", category: "marketing", reason: "" });
    await news("FLAGGED"); expect((await row(t)).status).toBe("approved"); await news("PAUSED"); await news("REJECTED", "", "SCAM"); expect(await row(t)).toMatchObject({ status: "rejected", reason: "SCAM" }); expect(await one("select count(*) from notifications where tenant_id=$1 and event like 'template_%'", [d.tenant])).toBe(3);
    const bad = await save(d); await submit(d, bad); await work(bad); await finish(bad, "refused", null, null, null, "meta:2388299"); expect(await row(bad)).toMatchObject({ status: "draft", reason: "meta:2388299" }); const copy = (await as(d.user, (q) => q("select copy_whatsapp_template($1) id", [t])))[0]!.id; expect((await row(copy)).status).toBe("draft"); await as(d.user, (q) => q("select remove_whatsapp_template($1)", [copy])); expect(await row(copy)).toBeUndefined();
    await as(d.user, (q) => q("select remove_whatsapp_template($1)", [t])); await news("APPROVED"); expect((await row(t)).status).toBe("retired");
  });
  it("reach a quiet customer or a willing lead, are counted, and stop at STOP", async () => {
    await clearOutgoing(); const d = await desk("cloud", "human"), from = phone(), t = await ready(d); await receive(d, from, "Hi"); const c = await chatOf(d); await sql("update whatsapp_chats set last_in_at=now()-interval '3 days', window_start=now()-interval '3 days' where id=$1", [c]);
    const m = await use(d, c, t); expect(await outgoing()).toMatchObject({ id: m, phone: from, template: { name: (await row(t)).name, language: "en", values: ["Meena", "B7"] } }); expect(await used(d.tenant, "whatsapp_conversations")).toEqual([1, 0]); await sql("select finish_whatsapp_message($1,$2,null,false)", [m, `wamid.${randomUUID()}`]);
    const to = phone(), l = await lead(d, "granted", to), made = await write(d, l, t); expect(await chat(made)).toMatchObject({ lead_id: l, phone: to }); expect((await sql("select kind, body from lead_activities where lead_id=$1", [l]))[0]).toMatchObject({ kind: "whatsapp", body: "Hi Meena, order B7 is ready." }); await receive(d, to, "STOP"); expect(await outgoing()).toBeNull(); expect((await messages(made))[0]).toMatchObject({ status: "failed" }); expect(await one("select consent from leads where id=$1", [l])).toBe("declined");
    const offer = await ready(d, "marketing"), other = phone(); await receive(d, other, "Hi"); await expect(use(d, await chatOf(d), offer)).rejects.toThrow(/TEMPLATE_NO_CONSENT/); // writing to us isn't agreeing to offers
    const late = await write(d, await lead(d, "granted"), t); await sql("update whatsapp_templates set status='paused' where id=$1", [t]); expect(await outgoing()).toBeNull(); expect((await messages(late))[0]!.status).toBe("failed");
  });
});
