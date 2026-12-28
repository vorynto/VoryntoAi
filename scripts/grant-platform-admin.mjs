// Usage: DATABASE_URL=postgres://... pnpm admin:grant person@example.com [role]
// Platform staff can only be appointed by someone with direct database access. There is no sign-up path to it.
import pg from "pg";

const [email, role = "super_admin"] = process.argv.slice(2);
if (!email) { console.error("Usage: pnpm admin:grant <email> [role]"); process.exit(1); }
const client = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:25422/postgres" });
await client.connect();
const { rows } = await client.query(
  `insert into platform_staff (user_id, role)
   select p.id, $2 from profiles p join auth.users u on u.id = p.id where p.email = lower($1) and u.email_confirmed_at is not null
   on conflict (user_id) do update set role = excluded.role returning user_id`, [email, role]);
if (rows.length) await client.query(
  `insert into audit_logs (actor_type, action, entity_type, entity_id, metadata) values ('system','platform_staff.granted','profile',$1,$2)`,
  [rows[0].user_id, JSON.stringify({ role })]);
await client.end();
if (!rows.length) { console.error("No verified account with that email. Sign up and confirm the email first."); process.exit(1); }
console.log(`${email} is now ${role}.`);
