import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import pg from "pg";

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:25422/postgres";
const MAIL = process.env.MAILPIT_URL ?? "http://127.0.0.1:25424";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(DB)) throw new Error("Refusing to run end-to-end tests against a non-local database");
const pool = new pg.Pool({ connectionString: DB, max: 3 });
export const sql = async (q: string, p: unknown[] = []) => (await pool.query(q, p)).rows as Record<string, never>[];
export const PASSWORD = "correct-horse-42";
export const unique = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const envValue = (key: string) => {
  if (process.env[key]) return process.env[key]!;
  const line = readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").find((l) => l.startsWith(`${key}=`));
  return line!.slice(key.length + 1).replace(/^"|"$/g, "");
};
/** The newest message to an address whose subject matches, read from the local mail catcher. */
export async function mailLink(to: string, subject: RegExp): Promise<string> {
  let href = "";
  await expect.poll(async () => {
    const list = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`).then((r) => r.json()) as { messages: { ID: string; Subject: string }[] };
    const hit = list.messages.find((m) => subject.test(m.Subject));
    if (!hit) return "";
    const msg = await fetch(`${MAIL}/api/v1/message/${hit.ID}`).then((r) => r.json()) as { HTML: string };
    return (href = (msg.HTML.match(/href="([^"]+)"/)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))));
  }, { timeout: 20_000, message: `email to ${to}` }).not.toBe("");
  return href;
}
/** Some Indian internet providers block supabase.co. Everything must work with the browser unable to reach it. */
export const blockSupabase = (page: Page) => page.context().route((u) => u.origin === new URL(envValue("NEXT_PUBLIC_SUPABASE_URL")).origin, (r) => r.abort("connectionclosed"));
export async function signUp(page: Page, email: string, name = "Asha Raman", paste = false) {
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const link = await mailLink(email, /confirm/i);
  if (paste) {
    // The address in Supabase's own default email.
    const q = new URL(link).searchParams; const back = new URL(link); back.searchParams.delete("token_hash"); back.searchParams.delete("type");
    await page.getByText("The link in the email doesn’t open?").click();
    await page.getByLabel("Link from the email").fill(`https://ref.supabase.co/auth/v1/verify?token=${q.get("token_hash")}&type=signup&redirect_to=${encodeURIComponent(back.href)}`);
    await page.getByRole("button", { name: "Continue" }).click();
    return;
  }
  await page.goto(link);
  await page.getByRole("button", { name: "Confirm and continue" }).click();
}
export async function logIn(page: Page, email: string) {
  await page.goto("/login");
  const form = page.locator("form").filter({ has: page.getByLabel("Password") });
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill(PASSWORD);
  await form.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
export async function fillCompany(page: Page, name: string) {
  await page.getByLabel("Company name").fill(name);
  await page.getByLabel("Business category").selectOption({ index: 1 });
}
export async function fillBilling(page: Page, state = "Tamil Nadu") {
  await page.getByLabel("Address").fill("12 Anna Salai, Chennai");
  await page.getByLabel("State").selectOption(state);
  await page.getByLabel("PIN code").fill("600002");
  await page.getByRole("checkbox").check();
}
/** A verified account and a paid workspace, without going through the screens that commerce.spec.ts already covers. */
export async function account(email: string, name = "Asha Raman") {
  const r = await fetch(`${envValue("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/admin/users`, { method: "POST", headers: { apikey: envValue("SUPABASE_SECRET_KEY"), authorization: `Bearer ${envValue("SUPABASE_SECRET_KEY")}`, "content-type": "application/json" }, body: JSON.stringify({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }) });
  if (!r.ok) throw new Error(`Could not create ${email}: ${r.status}`);
  return ((await r.json()) as { id: string }).id;
}
export async function workspace(owner: string, plan: string, company: string) {
  const [o] = await sql("select * from create_order($1,null,'new','sandbox',(select current_version_id from plans where code=$2),'monthly',null,1,null,'INR',$3,$4)", [owner, plan, JSON.stringify({ name: company, country: "IN" }), JSON.stringify({ country: "IN", state: "Tamil Nadu" })]) as unknown as { id: string; total_minor: number }[];
  await sql("select attach_provider_order($1,$2)", [o!.id, `sbx_${o!.id}`]); await sql("select record_payment('sandbox',$1,$2,$3,'INR','card')", [`sbx_${o!.id}`, `pay_${o!.id}`, o!.total_minor]); await sql("select run_provisioning($1)", [o!.id]);
  const [t] = await sql("select t.id, t.slug from tenants t join orders o on o.tenant_id = t.id where o.id = $1", [o!.id]) as unknown as { id: string; slug: string }[]; return t!;
}
export async function join(tenant: string, user: string, role: string) {
  await sql("insert into tenant_memberships (tenant_id, user_id, role_id, status, all_brands) select $1, $2, id, 'active', true from roles where tenant_id = $1 and key = $3", [tenant, user, role]);
}
