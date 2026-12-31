import { afterAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, buy, company, feature, newUser, one, order, pay, planVersion, pool, provision, sql } from "./helpers";

afterAll(() => pool.end());
const shift = (tenant: string, days: number) =>
  sql("update subscriptions set current_period_start = current_period_start - make_interval(days=>$2), current_period_end = current_period_end - make_interval(days=>$2), trial_ends_at = trial_ends_at - make_interval(days=>$2), grace_ends_at = grace_ends_at - make_interval(days=>$2) where tenant_id=$1", [tenant, days]);
const lifecycle = () => sql("select run_subscription_lifecycle()");
const status = (t: string) => one("select status from subscriptions where tenant_id=$1", [t]);

describe("payment and provisioning", () => {
  it("20 concurrent deliveries of one payment create one tenant, one subscription, one invoice", async () => {
    const u = await newUser();
    const o = await order(u.id, { plan: "growth" });
    const results = await Promise.all(Array.from({ length: 20 }, async () => { const p = await pay(o, `pay_${o.id}`); return [p.outcome, await provision(o)]; }));
    expect(results.filter(([p]) => p === "recorded")).toHaveLength(1);
    expect(new Set(results.map(([, r]) => (r as any).tenant_id)).size).toBe(1);
    expect(await one("select count(*) from tenants where created_by=$1", [u.id])).toBe(1);
    expect(await one("select count(*) from invoices where order_id=$1", [o.id])).toBe(1);
    expect(await one("select count(*) from payments where order_id=$1", [o.id])).toBe(1);
    expect(await one("select count(*) from email_outbox where recipient=$1 and template='welcome'", [u.email])).toBe(1);
  });

  it("an unpaid, failed or underpaid order never activates anything", async () => {
    const u = await newUser();
    const o = await order(u.id);
    expect(await provision(o)).toMatchObject({ status: "no_job" });
    await sql("select record_payment_failure('sandbox',$1,'pay_f',$2,'INR','declined')", [o.provider_order_id, o.total_minor]);
    expect(await provision(o)).toMatchObject({ status: "no_job" });
    expect(await pay(o, `pay_low_${o.id}`, 100)).toMatchObject({ outcome: "amount_mismatch" });
    expect(await provision(o)).toMatchObject({ status: "no_job" });
    expect(await one("select count(*) from tenants where created_by=$1", [u.id])).toBe(0);
    // A retry after a decline is still accepted.
    expect(await pay(o)).toMatchObject({ outcome: "recorded" });
    expect(await provision(o)).toMatchObject({ status: "succeeded" });
  });

  it("keeps the payment when provisioning fails, rolls back partial work, and recovers on retry", async () => {
    const u = await newUser();
    const o = await order(u.id);
    await pay(o);
    // Break a late step: the welcome email is written after tenant, roles, subscription and membership.
    await sql(`create function app.test_fail() returns trigger language plpgsql as $$ begin if new.recipient = '${u.email}' then raise exception 'simulated outage'; end if; return new; end $$`);
    await sql("create trigger test_fail before insert on email_outbox for each row execute function app.test_fail()");
    try {
      expect(await provision(o)).toMatchObject({ status: "failed", error: "simulated outage" });
      expect(await one("select count(*) from tenants where created_by=$1", [u.id])).toBe(0);
      expect(await one("select status from payments where order_id=$1", [o.id])).toBe("captured");
    } finally {
      await sql("drop trigger test_fail on email_outbox"); await sql("drop function app.test_fail()");
    }
    await sql("update tenant_provisioning_jobs set next_attempt_at = now() where order_id=$1", [o.id]);
    await lifecycle();
    expect(await one("select count(*) from tenants where created_by=$1", [u.id])).toBe(1);
  });

  it("reuses the open order on a double click and flags a second payment for refund", async () => {
    const u = await newUser();
    const [a, b] = await Promise.all([order(u.id, { company: "Same Co" }), order(u.id, { company: "Same Co" })]);
    expect(a.id).toBe(b.id);
    await pay(a); await provision(a);
    expect(await pay(a)).toMatchObject({ outcome: "duplicate_payment" });
    expect(await one("select count(*) from tenants where created_by=$1", [u.id])).toBe(1);
  });

  it("requires a verified email", async () => {
    const u = await newUser(false);
    await expect(order(u.id)).rejects.toThrow(/EMAIL_NOT_VERIFIED/);
    await expect(sql("select start_trial($1,$2,'monthly','{\"name\":\"Acme\"}')", [u.id, await planVersion("starter")])).rejects.toThrow(/EMAIL_NOT_VERIFIED/);
  });

  it("allows one trial per person", async () => {
    const u = await newUser();
    const v = await planVersion("starter");
    const start = () => one("select start_trial($1,$2,'monthly','{\"name\":\"Acme\"}')", [u.id, v]);
    const r = await Promise.allSettled([start(), start()]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    await expect(start()).rejects.toThrow(/TRIAL_ALREADY_USED/);
  });

  it("invoice numbers are consecutive under concurrency", async () => {
    const orders = await Promise.all(Array.from({ length: 8 }, async () => { const o = await order((await newUser()).id); await pay(o); return o; }));
    await Promise.all(orders.map(provision));
    const all = (await sql("select right(number,5)::int n from invoices order by 1")).map((r) => r.n);
    expect(all).toEqual(Array.from({ length: all.length }, (_, i) => i + 1));
  });
});

describe("pricing", () => {
  it("applies CGST+SGST in the seller's state, IGST elsewhere, and discounts before tax", async () => {
    const u = await newUser();
    const local = await order(u.id);
    expect(local).toMatchObject({ subtotal_minor: 299900, tax_minor: 53982, total_minor: 353882, tax_breakdown: { cgst_minor: 26991, sgst_minor: 26991 } });
    expect((await order(u.id, { state: "Kerala" })).tax_breakdown).toEqual({ rate_bps: 1800, igst_minor: 53982 });
    expect(await order(u.id, { coupon: "launch20" })).toMatchObject({ discount_minor: 59980, tax_minor: 43186, total_minor: 283106 });
    await expect(order(u.id, { coupon: "NOPE" })).rejects.toThrow(/COUPON_INVALID/);
  });

  it("prorates an upgrade and keeps the billing period", async () => {
    const { owner, tenant } = await company("starter");
    await shift(tenant, 10);
    const [s] = await sql("select extract(epoch from current_period_end-now())/extract(epoch from current_period_end-(current_period_end-interval '1 month')) f, current_period_end e from subscriptions where tenant_id=$1", [tenant]);
    const { order: o } = await buy(owner.id, { tenant, kind: "change", plan: "growth" });
    expect(Math.abs(o.subtotal_minor - (999900 - 299900) * Number(s!.f))).toBeLessThan(50);
    expect(await one("select current_period_end from subscriptions where tenant_id=$1", [tenant])).toEqual(s!.e);
    expect((await feature(tenant, "module.google_ads")).state).toBe("included");
  });

  it("refuses an immediate downgrade; schedules it and applies it at renewal without deleting data", async () => {
    const { owner, tenant } = await company("growth");
    for (let i = 0; i < 3; i++) await addBrand(owner.id, tenant);
    await expect(order(owner.id, { tenant, kind: "change", plan: "starter" })).rejects.toThrow(/NOT_AN_UPGRADE/);
    const v = await planVersion("starter");
    await as(owner.id, (q) => q("select schedule_plan_change($1,$2,'monthly')", [tenant, v]));
    expect((await feature(tenant, "brands")).limit_value).toBe(3);
    await shift(tenant, 31);
    const { order: o } = await buy(owner.id, { tenant, kind: "renewal" });
    expect(o.subtotal_minor).toBe(299900);
    expect(await feature(tenant, "brands")).toMatchObject({ limit_value: 1, consumed: 3, state: "limit_reached" });
    expect(await one("select count(*) from brands where tenant_id=$1 and status='active'", [tenant])).toBe(3);
    await expect(addBrand(owner.id, tenant)).rejects.toThrow(/LIMIT_REACHED/);
  });

  it("renewing early extends the end date without resetting the quota window", async () => {
    const { owner, tenant } = await company("starter");
    await shift(tenant, 20);
    await sql("select reserve_usage($1,'poster_generations',5,'r')", [tenant]);
    const before = await feature(tenant, "poster_generations");
    await buy(owner.id, { tenant, kind: "renewal" });
    const after = await feature(tenant, "poster_generations");
    expect(after.reserved).toBe(5);
    expect(after.period_start).toEqual(before.period_start);
    expect(await one("select current_period_end > now() + interval '35 days' from subscriptions where tenant_id=$1", [tenant])).toBe(true);
  });

  it("add-ons raise limits, unlock modules, and renew with the plan", async () => {
    const { owner, tenant } = await company("starter");
    await buy(owner.id, { tenant, kind: "addon", addon: "extra_brand", qty: 2 });
    expect((await feature(tenant, "brands")).limit_value).toBe(3);
    expect((await feature(tenant, "module.voice")).state).toBe("addon_required");
    // Nobody can be charged for a module that isn't released.
    const release = (module: string, minutes: string) => sql("update features set release_status = case key when 'module.voice' then $1 else $2 end where key in ('module.voice','calling_minutes')", [module, minutes]);
    await release("in_development", "in_development");
    for (const addon of ["voice_module", "voice_minutes_100"]) await expect(order(owner.id, { tenant, kind: "addon", addon })).rejects.toThrow(/ADDON_NOT_RELEASED/);
    await release("available", "available");
    try {
      await expect(order(owner.id, { tenant, kind: "addon", addon: "voice_minutes_100" })).rejects.toThrow(/ADDON_INCOMPATIBLE/);
      await buy(owner.id, { tenant, kind: "addon", addon: "voice_module" });
    } finally { await release("beta", "in_development"); }
    expect((await feature(tenant, "module.voice")).state).toBe("included");
    const renewal = await order(owner.id, { tenant, kind: "renewal" }).catch((e) => e);
    if (renewal instanceof Error) { expect(renewal.message).toMatch(/TOO_EARLY/); await shift(tenant, 5); }
    expect((await order(owner.id, { tenant, kind: "renewal" })).subtotal_minor).toBe(299900 + 2 * 99900 + 199900);
  });

  it("members without billing permission cannot buy", async () => {
    const { owner, tenant } = await company("growth");
    const u = await addMember(tenant, owner.id, "graphic_designer");
    await expect(order(u.id, { tenant, kind: "change", plan: "professional" })).rejects.toThrow(/FORBIDDEN:billing.manage/);
    expect(await as(u.id, (q) => q("select id from invoices where tenant_id=$1", [tenant]))).toEqual([]);
  });
});

describe("usage metering", () => {
  it("100 concurrent requests against a quota of 30 reserve exactly 30", async () => {
    const { tenant } = await company("starter");
    const r = await Promise.all(Array.from({ length: 100 }, (_, i) => one("select reserve_usage($1,'poster_generations',1,$2)", [tenant, `k${i}`])));
    expect(r.filter((x) => x.ok)).toHaveLength(30);
    expect(await feature(tenant, "poster_generations")).toMatchObject({ reserved: 30, remaining: 0, state: "limit_reached" });
  });

  it("consumes on success, releases on failure, and is idempotent", async () => {
    const { tenant } = await company("starter");
    const res = (k: string, n = 1) => one("select reserve_usage($1,'poster_generations',$3,$2)", [tenant, k, n]);
    const a = await res("a", 3), b = await res("b", 2), again = await res("a", 3);
    expect(again).toMatchObject({ reservation_id: a.reservation_id, replayed: true });
    await sql("select consume_usage($1)", [a.reservation_id]); await sql("select consume_usage($1)", [a.reservation_id]);
    await sql("select release_usage($1)", [b.reservation_id]);
    expect(await one("select consume_usage($1)", [b.reservation_id])).toMatchObject({ ok: false, status: "released" });
    expect(await feature(tenant, "poster_generations")).toMatchObject({ consumed: 3, reserved: 0, remaining: 27 });
    await expect(res("a", 9)).rejects.toThrow(/IDEMPOTENCY_CONFLICT/);
    await expect(sql("delete from usage_ledger where tenant_id=$1", [tenant])).rejects.toThrow(/IMMUTABLE/);
  });

  it("returns abandoned reservations to the pool", async () => {
    const { tenant } = await company("starter");
    await sql("select reserve_usage($1,'video_generations',5,'x')", [tenant]);
    await sql("update usage_reservations set expires_at = now() where tenant_id=$1", [tenant]);
    expect(await one("select reserve_usage($1,'video_generations',5,'y')", [tenant])).toMatchObject({ ok: true });
  });

  it("denies a feature the plan does not include, and resets monthly on an annual plan", async () => {
    const u = await newUser();
    const { tenant } = await buy(u.id, { plan: "starter", interval: "annual" });
    expect(await one("select reserve_usage($1,'whatsapp_conversations',1,'w')", [tenant])).toMatchObject({ ok: false, reason: "upgrade_required" });
    await sql("select reserve_usage($1,'poster_generations',30,'m1')", [tenant]);
    expect((await feature(tenant, "poster_generations")).remaining).toBe(0);
    await sql("update subscriptions set current_period_start = current_period_start - interval '32 days' where tenant_id=$1", [tenant]);
    expect((await feature(tenant, "poster_generations")).remaining).toBe(30);
  });

  it("two simultaneous inserts cannot both take the last brand slot", async () => {
    const { owner, tenant } = await company("starter");
    const r = await Promise.allSettled(Array.from({ length: 6 }, () => addBrand(owner.id, tenant)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await one("select count(*) from brands where tenant_id=$1", [tenant])).toBe(1);
  });
});

describe("lifecycle", () => {
  it("active → past due → grace → suspended → paid again", async () => {
    const { owner, tenant } = await company("starter");
    const len = await one("select (current_period_end::date - current_period_start::date) from subscriptions where tenant_id=$1", [tenant]);
    await shift(tenant, len); await lifecycle();
    expect(await status(tenant)).toBe("past_due");
    await addBrand(owner.id, tenant);                       // still works while past due
    await shift(tenant, 2); await lifecycle();
    expect(await status(tenant)).toBe("grace_period");
    await shift(tenant, 6);                                  // grace over, job has NOT run yet: access already stops
    await expect(as(owner.id, (q) => q("insert into projects (tenant_id, brand_id, name) select tenant_id, id, 'p' from brands where tenant_id=$1", [tenant]))).rejects.toThrow(/row-level security/);
    await lifecycle();
    expect(await status(tenant)).toBe("suspended");
    await buy(owner.id, { tenant, kind: "activate", plan: "starter" });
    expect(await status(tenant)).toBe("active");
    expect((await feature(tenant, "brands")).has_access).toBe(true);
  });

  it("trial expiry blocks work, keeps data, and converts on payment", async () => {
    const u = await newUser();
    const tenant = await one("select start_trial($1,$2,'monthly','{\"name\":\"Trial Co\"}')", [u.id, await planVersion("starter")]);
    expect((await feature(tenant, "module.crm")).state).toBe("trial");
    await addBrand(u.id, tenant);
    await shift(tenant, 15);
    expect((await feature(tenant, "module.crm")).state).toBe("subscription_expired");
    await lifecycle(); await lifecycle();
    expect(await status(tenant)).toBe("expired");
    expect(await one("select count(*) from email_outbox where recipient=$1 and template='trial_expired'", [u.email])).toBe(1);
    expect(await as(u.id, (q) => q("select id from brands where tenant_id=$1", [tenant]))).toHaveLength(1);
    await buy(u.id, { tenant, kind: "activate", plan: "growth" });
    expect((await feature(tenant, "module.google_ads")).state).toBe("included");
  });

  it("cancellation keeps access until the period ends", async () => {
    const { owner, tenant } = await company("starter");
    await as(owner.id, (q) => q("select set_cancel_at_period_end($1,true)", [tenant]));
    expect((await feature(tenant, "module.crm")).has_access).toBe(true);
    await shift(tenant, 32); await lifecycle();
    expect(await status(tenant)).toBe("cancelled");
    expect((await feature(tenant, "module.crm")).state).toBe("subscription_expired");
  });
});
