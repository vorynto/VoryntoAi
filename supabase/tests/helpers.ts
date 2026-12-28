import { randomUUID } from "node:crypto";
import pg from "pg";

pg.types.setTypeParser(20, Number); // bigint -> number; test values are small

const url = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:25422/postgres";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error("Refusing to run database tests against a non-local database");
export const pool = new pg.Pool({ connectionString: url, max: 30 });

export type Row = Record<string, any>;
export const sql = async (q: string, p: unknown[] = []): Promise<Row[]> => (await pool.query(q, p)).rows;
export const one = async (q: string, p: unknown[] = []): Promise<any> => Object.values((await sql(q, p))[0] ?? {})[0];

/** Runs queries exactly as PostgREST would for a signed-in user. */
export async function as<T>(user: string | null, fn: (q: typeof sql) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const role = user ? "authenticated" : "anon";
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user ?? undefined, role })]);
    await c.query(`set local role ${role}`);
    const r = await fn(async (q, p = []) => (await c.query(q, p)).rows);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

export async function newUser(verified = true) {
  const id = randomUUID();
  const email = `u-${id.slice(0, 13)}@test.local`;
  await sql(
    `insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, $3, '{"full_name":"Test User"}')`,
    [id, email, verified ? new Date() : null],
  );
  return { id, email };
}
export const planVersion = (code: string) => one("select current_version_id from plans where code = $1", [code]);

export async function order(user: string, o: { tenant?: string; kind?: string; plan?: string; interval?: string; addon?: string; qty?: number; coupon?: string; company?: string; state?: string } = {}) {
  const kind = o.kind ?? "new";
  const version = ["new", "activate", "change"].includes(kind) ? await planVersion(o.plan ?? "starter") : null;
  const addon = o.addon ? await one("select id from addons where code = $1", [o.addon]) : null;
  const [row] = await sql(
    `select * from create_order($1,$2,$3,'sandbox',$4,$5,$6,$7,$8,'INR',$9,$10)`,
    [user, o.tenant ?? null, kind, version, version ? (o.interval ?? "monthly") : null, addon, o.qty ?? 1, o.coupon ?? null,
     JSON.stringify(kind === "new" ? { name: o.company ?? `Co ${randomUUID().slice(0, 8)}`, country: "IN" } : {}),
     JSON.stringify({ country: "IN", state: o.state ?? "Tamil Nadu" })],
  );
  await sql("select attach_provider_order($1,$2)", [row!.id, `sbx_${row!.id}`]);
  return { ...row!, provider_order_id: `sbx_${row!.id}` } as Row;
}
export const pay = (o: Row, paymentId = `pay_${randomUUID()}`, amount = o.total_minor) =>
  one("select record_payment('sandbox',$1,$2,$3,'INR','card')", [o.provider_order_id, paymentId, amount]);
export const provision = (o: Row) => one("select run_provisioning($1)", [o.id]);

export async function buy(user: string, o: Parameters<typeof order>[1] = {}) {
  const ord = await order(user, o);
  await pay(ord);
  const r = await provision(ord);
  if (r.status !== "succeeded") throw new Error(JSON.stringify(r));
  return { order: ord, tenant: r.tenant_id as string };
}
export async function company(plan = "starter") {
  const owner = await newUser();
  const { tenant, order: o } = await buy(owner.id, { plan });
  return { owner, tenant, order: o };
}
/** Adds a member through the real invite + accept flow. */
export async function addMember(tenant: string, inviter: string, roleKey: string, brandIds: string[] | null = null) {
  const u = await newUser();
  const role = await one("select id from roles where tenant_id = $1 and key = $2", [tenant, roleKey]);
  const [inv] = await as(inviter, (q) => q("select invite_member($1,$2,$3,$4) as id", [tenant, u.email, role, brandIds]));
  const token = await one("select payload->>'token' from email_outbox where dedupe_key = $1", [`invite:${inv!.id}`]);
  await as(u.id, (q) => q("select accept_invitation($1)", [token]));
  return u;
}
export const addBrand = async (user: string, tenant: string, name = `B ${randomUUID().slice(0, 8)}`) => {
  await as(user, (q) => q("insert into brands (tenant_id, name) values ($1,$2)", [tenant, name]));
  return (await one("select id from brands where tenant_id = $1 and name = $2", [tenant, name])) as string;
};
export async function staff(role = "super_admin") {
  const u = await newUser();
  await sql("insert into platform_staff (user_id, role) values ($1,$2)", [u.id, role]);
  return u;
}
export const feature = async (tenant: string, key: string) => (await sql("select * from app.resolve_entitlements($1) where feature_key = $2", [tenant, key]))[0]!;
