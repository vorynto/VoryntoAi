import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { envValue, fillBilling, fillCompany, logIn, mailLink, signUp, sql, unique } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("e2e"), owner = `${id}@example.test`, member = `${id}-m@example.test`, admin = `${id}-admin@example.test`, company = `Kaveri ${id}`;
let slug = "";
test.beforeAll(async () => {
  await sql("delete from app.rate_limits");
  await sql("update email_outbox set status = 'sent' where status in ('pending','sending') and recipient like '%@test.local'"); // left by the database tests
});

const nav = (page: Page) => page.getByRole("navigation", { name: "Workspace" }).first();

test("a visitor buys a plan: sign up, verify, decline, pay, get a workspace and an invoice", async ({ page }) => {
  await page.goto("/pricing");
  await page.getByTestId("plan-starter").getByRole("link", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/\/signup\?next=/);
  await signUp(page, owner);
  await expect(page.getByRole("heading", { name: "Subscribe to Starter" })).toBeVisible();
  await fillCompany(page, company);
  await fillBilling(page);
  await expect(page.getByTestId("total")).toHaveText("₹3,538.82");
  await expect(page.getByText("CGST 9% + SGST 9%")).toBeVisible();
  await page.getByRole("button", { name: "Continue to payment" }).click();

  await page.getByRole("button", { name: "Simulate declined payment" }).click();
  await expect(page.getByText("Payment didn’t go through")).toBeVisible();
  expect(await sql("select 1 from tenants where name = $1", [company])).toHaveLength(0);

  await page.getByRole("button", { name: "Simulate successful payment" }).click();
  await page.waitForURL(/\/app\/[^/]+\/onboarding/);
  slug = new URL(page.url()).pathname.split("/")[2]!;
  await page.getByRole("button", { name: "Next" }).click(); await expect(page.getByText("Onboarding, 1 of 3")).toBeVisible(); // the first answers are needed
  await page.getByLabel("What does your business do?").fill("Filter coffee, roasted in Kumbakonam.");
  await page.getByLabel("Who do you sell to?").fill("Homes and offices in Tamil Nadu.");
  await page.getByRole("button", { name: "Next" }).click(); await page.getByLabel("Languages").fill("Tamil"); await page.getByRole("button", { name: "Next" }).click(); await expect(page.getByText("Onboarding, 3 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(`**/app/${slug}`);

  await page.goto(`/app/${slug}/billing`);
  await page.getByRole("link", { name: "View", exact: true }).click();
  await expect(page.getByText("Total paid")).toBeVisible();
  await expect(page.getByText("₹3,538.82")).toBeVisible();
  expect(await mailLink(owner, /is ready/)).toContain(`/app/${slug}/onboarding`);
});

test("locked modules stay locked by URL, and the plan’s brand limit holds", async ({ page }) => {
  await logIn(page, owner);
  await page.goto(`/app/${slug}/modules/voice`);
  await expect(page.getByText("Not in your plan")).toBeVisible();
  await expect(page.getByRole("link", { name: "Buy add-on" })).toBeVisible();
  await page.goto(`/checkout?workspace=${slug}&kind=addon&addon=voice_minutes_100`); // Calling minutes aren’t released, so they can’t be bought.
  await expect(page.getByRole("heading", { name: "Choose a plan first" })).toBeVisible();
  await page.goto(`/app/${slug}/brands`);
  await page.getByLabel("Brand name").fill("Kaveri Coffee");
  await page.getByRole("button", { name: "Add brand" }).click();
  await expect(page.getByRole("link", { name: /Kaveri Coffee/ })).toBeVisible();
  await page.goto(`/app/${slug}/brands`);
  await expect(page.getByRole("button", { name: "Add brand" })).toBeDisabled();
});

test("an invited teammate gets only their role’s access", async ({ page, browser }) => {
  await logIn(page, owner);
  await page.goto(`/app/${slug}/team/roles`);
  await page.getByText("Create a role").click();
  const create = page.locator("details[open]");
  await create.getByLabel("Role name").fill("Viewer only");
  await create.getByRole("checkbox").first().check();
  await create.getByRole("button", { name: "Save role" }).click();
  await expect(page.locator("summary", { hasText: "Viewer only" })).toBeVisible();

  await page.goto(`/app/${slug}/team`);
  await page.getByLabel("Email").fill(member);
  await page.getByLabel("Role").last().selectOption({ label: "Viewer only" });
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText("Waiting to join")).toBeVisible();
  const link = await mailLink(member, /^Join/);

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByRole("link", { name: "Create an account" }).click();
  await signUp(other, member, "Vikram Iyer");
  await other.getByRole("button", { name: "Join workspace" }).click();
  await other.waitForURL(`**/app/${slug}`);
  await expect(nav(other).getByRole("link", { name: "Subscription & Billing" })).toHaveCount(0);
  await other.goto(`/app/${slug}/billing`);
  await expect(other.getByText("₹2,999")).toHaveCount(0);
  await other.goto(`/app/${slug}/modules/voice`);
  await other.getByRole("button", { name: "Request this module" }).click();
  expect(await mailLink(owner, /asked for/)).toContain("/billing");
  await other.context().close();
});

test("a trial needs no payment, and a second one is refused", async ({ page }) => {
  await page.goto("/pricing");
  await page.getByTestId("plan-growth").getByRole("link", { name: /trial/ }).click();
  await signUp(page, `${id}-t@example.test`, "Asha Raman", true); // with the link pasted, as for a network that blocks it
  await fillCompany(page, `Trial ${id}`);
  await page.getByLabel("State").selectOption("Kerala");
  await page.getByRole("button", { name: "Start trial" }).click();
  await page.waitForURL(/onboarding/);
  await expect(page.getByText(/Your trial ends on/)).toBeVisible();
  await page.goto("/checkout?plan=growth&interval=monthly&trial=1");
  await fillCompany(page, `Trial again ${id}`);
  await page.getByLabel("State").selectOption("Kerala");
  await page.getByRole("button", { name: "Start trial" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  // Strangers get a 404, not a hint that the workspace exists.
  expect((await page.goto(`/app/${slug}`))?.status()).toBe(404);
  expect((await page.goto("/admin"))?.status()).toBe(404);
});

test("Super Admin publishes a plan, creates a company, and suspends another", async ({ page }) => {
  await page.goto("/signup");
  await signUp(page, admin, "Platform Admin");
  await page.waitForURL(/\/pricing/);
  await sql("insert into platform_staff (user_id, role) select id, 'super_admin' from profiles where email = $1", [admin]);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Platform overview" })).toBeVisible();

  for (const [path, name] of [["addons", "Add-ons"], ["agents", "AI Agents"], ["knowledge", "Global Knowledge"], ["templates", "Creative Templates"], ["system", "System Health"], ["operations", "Provisioning"]]) { await page.goto(`/admin/${path}`); await expect(page.getByRole("heading", { level: 1, name })).toBeVisible(); }
  await page.goto("/admin/templates"); await expect(page.getByRole("img", { name: /Spotlight, Instagram square/ })).toBeVisible(); expect(await page.locator("main img").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  page.once("dialog", (x) => void x.accept()); await page.goto("/admin/agents"); await page.getByRole("button", { name: "Switch off Voice Assistant" }).click(); await page.getByRole("button", { name: "Switch on Voice Assistant" }).click(); await expect(page.getByRole("button", { name: "Switch off Voice Assistant" })).toBeVisible();
  await page.goto("/admin/knowledge/new"); await page.getByLabel("Title").fill(`Note ${id}`); await page.getByRole("checkbox").check(); await page.getByRole("button", { name: "Save note" }).click(); await expect(page.getByText("write the text before you publish")).toBeVisible(); await page.getByRole("checkbox").uncheck(); await page.getByRole("button", { name: "Save note" }).click(); await page.waitForURL(/knowledge\/[0-9a-f-]{36}$/); await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Note ${id}`);
  page.once("dialog", (x) => void x.accept()); await page.getByRole("button", { name: "Delete this note" }).click(); await page.waitForURL(/knowledge$/);

  const code = id.replace(/[^a-z0-9]/g, "");
  await page.goto("/admin/plans/new");
  await page.getByLabel("Name").fill(`Solo ${code}`);
  // Typed the way people type: capitals, a stray space, and a rupee sign with a comma.
  await page.getByLabel("Code").fill(` ${code.toUpperCase()} `);
  await page.getByLabel("Monthly").fill("₹1,234");
  await page.getByLabel("Team members access").selectOption("limit");
  await page.getByLabel("Team members limit").fill("2");
  await page.getByRole("button", { name: "Create plan" }).click();
  await page.waitForURL(/\/admin\/plans\/[0-9a-f-]{36}/);
  // No code at all: made from the name. The same name again is explained, not lost.
  for (const again of [false, true]) {
    await page.goto("/admin/plans/new"); await page.getByLabel("Name").fill(`Blank Code ${code}`); await page.getByLabel("Annual").fill("9,999"); await page.getByLabel("Who can see it").selectOption("private"); await page.getByRole("button", { name: "Create plan" }).click();
    if (again) await expect(page.getByText(`Another plan already uses the code “blank-code-${code}”`)).toBeVisible(); else await page.waitForURL(/\/admin\/plans\/[0-9a-f-]{36}/);
  }
  await page.goto("/pricing");
  await expect(page.getByTestId(`plan-${code}`)).toContainText("₹1,234");
  await sql("update plans set status = 'archived' where code = $1", [code]);

  await page.goto("/admin/companies/new");
  await page.getByLabel("Company name").fill(`Assigned ${id}`);
  await page.getByLabel("Owner’s email").fill(`${id}-o@example.test`);
  await page.getByLabel("Plan").selectOption({ label: "Professional" });
  await page.getByLabel("Note").fill("Bank transfer UTR 1234");
  await page.getByRole("button", { name: "Create company" }).click();
  await expect(page.getByRole("heading", { name: `Assigned ${id}` })).toBeVisible();
  expect(await mailLink(`${id}-o@example.test`, /^Join/)).toContain("/invite/");

  await page.goto(`/admin/companies?q=${encodeURIComponent(company)}`);
  await page.getByRole("link", { name: company }).click();
  await expect(page.getByText("Kaveri Coffee")).toHaveCount(0); // private until support access is opened
  await page.getByLabel("Reason").nth(1).fill("Ticket 42: checking brand setup");
  await page.getByRole("button", { name: "Open for 60 minutes" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Kaveri Coffee" })).toBeVisible();
  await page.getByRole("button", { name: "End access now" }).click();
  await expect(page.getByText("Kaveri Coffee")).toHaveCount(0);
  await page.locator("#reason-suspended").fill("Payment dispute");
  await page.getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("This company is suspended")).toBeVisible();
  for (const p of ["finance", "operations", "leads", "audit", "settings", "plans"]) expect((await page.goto(`/admin/${p}`))?.status(), p).toBe(200);
});

test("a suspended company can read but not write", async ({ page }) => {
  await logIn(page, owner);
  await page.goto(`/app/${slug}`);
  await expect(page.getByText("This workspace is suspended")).toBeVisible();
  await page.goto(`/app/${slug}/brands`);
  await expect(page.getByRole("link", { name: /Kaveri Coffee/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add brand" })).toBeDisabled();
});

test("webhooks and cron reject callers who can’t prove who they are", async ({ request }) => {
  const body = JSON.stringify({ id: `evt_${id}`, event: { type: "captured", providerOrderId: "x", paymentId: "y", amountMinor: 1, currency: "INR" } });
  const send = (sig: string) => request.post("/api/webhooks/sandbox", { data: body, headers: { "content-type": "text/plain", "x-sandbox-signature": sig } });
  expect((await send("00")).status()).toBe(401);
  expect((await send(createHmac("sha256", envValue("SANDBOX_WEBHOOK_SECRET")).update(body).digest("hex"))).status()).toBe(200);
  expect((await request.post("/api/webhooks/razorpay", { data: body })).status()).toBe(404);
  expect((await request.post("/api/cron/lifecycle")).status()).toBe(401);
  expect((await request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } })).status()).toBe(200);
});

test("a plan renews by itself: approve, hear first, pay once, turn it off", async ({ page }) => {
  await logIn(page, owner); const t = (await sql("select id from tenants where slug=$1", [slug]))[0]!.id; const cron = async () => expect((await page.request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } })).ok()).toBe(true);
  await sql("update tenants set status='active' where id=$1", [t]); // an earlier test suspended it
  const turnOn = async (how: string) => { await page.goto(`/app/${slug}/billing`); await page.getByLabel("Mobile number linked to your card or UPI").fill("98400 12345"); await page.getByRole("button", { name: "Turn on", exact: true }).click(); await expect(page.getByRole("heading", { name: "Approve automatic renewal" })).toBeVisible(); await page.getByRole("button", { name: how }).click(); await page.waitForURL(/\/billing\?autopay=/); };
  await turnOn("Simulate refusal"); await expect(page.getByText("Not turned on")).toBeVisible();
  await turnOn("Simulate approval"); await expect(page.getByText("On, using Test card")).toBeVisible();
  await sql("update subscriptions set current_period_start=now()-interval '28 days', current_period_end=now()+interval '2 days' where tenant_id=$1", [t]); await cron(); await page.reload(); await expect(page.getByText(/will be charged on or after/)).toBeVisible();
  const invoices = async () => Number((await sql("select count(*)::int n from invoices where tenant_id=$1", [t]))[0]!.n), before = await invoices(); await cron(); expect(await invoices()).toBe(before); // not before its time
  await sql("update autopay_charges set charge_after=now()-interval '1 minute' where tenant_id=$1 and status='planned'", [t]); await cron(); await cron(); expect(await invoices()).toBe(before + 1);
  expect(Number((await sql("select extract(day from current_period_end-now())::int n from subscriptions where tenant_id=$1", [t]))[0]!.n)).toBeGreaterThan(27);
  await page.reload(); page.once("dialog", (d) => d.accept()); await page.getByRole("button", { name: "Turn off" }).click(); await expect(page.getByRole("button", { name: "Turn on", exact: true })).toBeVisible();
  expect(await sql("select 1 from autopay_mandates where tenant_id=$1 and (not approval_returned or status<>'stopped')", [t])).toHaveLength(0);
});
