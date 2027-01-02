import { expect, test } from "@playwright/test";
import { account, logIn, sql, unique, workspace } from "./helpers";
/* A made-up name leads to this machine. Our form check needs a secure page, which a real address has. */
const id = unique("addr"), HOST = `offers.${id}.test`, AT = `http://${HOST}:3000`, owner = `${id}@example.test`, boss = `${id}-s@example.test`, first = `${id}-sale`, second = `${id}-toys`, foreign = `${id}-other`;
test.use({ channel: "chromium", launchOptions: { args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=${AT}`] } });
let tenant: { id: string; slug: string }; const pages: Record<string, string> = {};
test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "professional", `Toys ${id}`); const other = await workspace(await account(`${id}-o@example.test`), "professional", `Other ${id}`); await sql("insert into platform_staff (user_id, role) values ($1, 'super_admin')", [await account(boss, "Sita Staff")]);
  const make = async (t: string, brand: string, slug: string, heading: string, form: string | null) => {
    const content = JSON.stringify((await sql("select app.clean_page($1, $2, $3) c", [t, brand, JSON.stringify({ sections: [{ type: "hero", heading }, ...(form ? [{ type: "form", heading: "Ask us", form }] : [])] })]))[0]!.c), [p] = await sql("insert into landing_pages (tenant_id, brand_id, name, slug, draft) values ($1, $2, $3, $4, $5) returning id", [t, brand, heading, slug, content]);
    const [v] = await sql("insert into landing_page_versions (tenant_id, page_id, number, content) values ($1, $2, 1, $3) returning id", [t, p!.id, content]); await sql("update landing_pages set published_version_id = $2, published_at = now() where id = $1", [p!.id, v!.id]); pages[slug] = p!.id!;
  };
  for (const t of [tenant.id, other.id]) {
    for (const k of ["module.landing_pages", "landing_pages"]) await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, is_unlimited, reason) values ($1,$2,true,$3,'E2E') on conflict (tenant_id, feature_key) do nothing", [t, k, k === "landing_pages"]);
    const [b] = await sql("insert into brands (tenant_id, name) values ($1, 'Lotus Toys') returning id", [t]); if (t === other.id) { await make(t, b!.id!, foreign, "Not theirs", null); continue; }
    const [f] = await sql("insert into lead_forms (tenant_id, brand_id, title, thanks) values ($1, $2, 'Ask us', 'We will call you.') returning id", [t, b!.id]); await make(t, b!.id!, first, "Festival sale", f!.id!); await make(t, b!.id!, second, "Wooden toys", null);
  }
});
test("a company shows its pages at its own web address, and nothing else of ours is there", async ({ page, browser }) => {
  test.setTimeout(120_000); const home = `/app/${tenant.slug}/modules/landing_pages/address`; await logIn(page, owner); await page.goto(home); await expect(page.getByText("Your plan doesn’t include this")).toBeVisible(); await expect(page.getByLabel("Web address")).toHaveCount(0);
  await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, limit_value, reason) values ($1,'custom_domains',true,2,'E2E')", [tenant.id]); await page.reload();
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add this address" }) }); await add.getByLabel("Web address").fill(`${id}.test`); await add.getByRole("button").click(); await expect(page.getByText("Put something in front, such as")).toBeVisible();
  await add.getByLabel("Web address").fill(`https://${HOST.toUpperCase()}/anything`); await add.getByRole("button").click(); const card = page.locator("section").filter({ has: page.getByRole("heading", { name: HOST }) }); await expect(card.getByText(`_vorynto.${HOST}`)).toBeVisible();
  // Nobody owns this name, so the real lookup finds nothing, or can't look. Either way it stays unproven.
  await card.getByRole("button", { name: "Check my records" }).click(); await expect(card.getByText(/can’t see the TXT record yet|couldn’t look up your records/)).toBeVisible({ timeout: 30_000 });
  await card.getByLabel("First page").selectOption({ label: "Festival sale" }); await card.getByRole("button", { name: "Save first page" }).click(); await expect(card.getByText("Saved.")).toBeVisible();
  const visitor = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage(); expect((await visitor.goto(AT))!.status()).toBe(404); await expect(visitor.getByText("There is no page here")).toBeVisible();
  const [d] = await sql("select id from page_domains where host = $1", [HOST]); await sql("select page_domain_checked($1, true)", [d!.id]); await page.reload(); await expect(card.getByText("We’re connecting it")).toBeVisible();

  const staff = await (await browser.newContext()).newPage(); await logIn(staff, boss); await staff.goto("/admin/pages"); const row = staff.getByRole("listitem").filter({ hasText: HOST }); await row.getByRole("button", { name: "I’ve added it to our hosting" }).click(); await expect(row.getByText("Connected", { exact: true })).toBeVisible();
  await visitor.goto(`${AT}/?utm_source=poster`); await expect(visitor.getByRole("heading", { name: "Festival sale" })).toBeVisible(); await expect.poll(async () => Number((await sql("select coalesce(sum(views),0) n from landing_page_days where page_id = $1", [pages[first]]))[0]!.n)).toBe(1);
  await expect(visitor.locator("link[rel=canonical]")).toHaveAttribute("href", new RegExp(`^https://${HOST}/?$`));
  await visitor.getByLabel("Your name").fill("Ravi Kumar"); await visitor.getByLabel("Phone").first().fill("9840012345"); for (const box of await visitor.getByRole("checkbox").all()) await box.check(); await visitor.locator("form button[type=submit]").click(); await expect(visitor.getByText("We will call you.")).toBeVisible({ timeout: 30_000 }); expect(await sql("select 1 from leads where tenant_id = $1", [tenant.id])).toHaveLength(1);
  await visitor.goto(`${AT}/${second}`); await expect(visitor.getByRole("heading", { name: "Wooden toys" })).toBeVisible(); await visitor.getByRole("link", { name: "Report this page" }).click(); await visitor.getByRole("link", { name: "Back to the page" }).click(); await visitor.waitForURL(`${AT}/${second}`);
  // Nothing of ours, and nobody else's pages.
  for (const path of ["/login", "/app", "/pricing", "/admin", "/robots.txt", "/api/health", "/files/sign/x", `/${foreign}`, `/p/${foreign}`, "/own"]) { const r = await visitor.goto(AT + path); expect(r!.status(), path).toBe(404); await expect(visitor.getByLabel("Password")).toHaveCount(0); }
  expect((await page.request.get("/own")).status()).toBe(404); expect((await page.request.get("/login", { maxRedirects: 0 })).status()).toBeLessThan(400);
  await page.goto(`/app/${tenant.slug}/modules/landing_pages/${pages[second]}`); await expect(page.getByText(`https://${HOST}/${second}`)).toBeVisible();

  await row.getByText("Stop this address").click(); await row.getByLabel("Your reason").fill("It copies another shop’s name."); await row.getByRole("button", { name: "Stop it now" }).click(); await expect(row.getByText("Stopped", { exact: true })).toBeVisible(); expect((await visitor.goto(AT))!.status()).toBe(404);
  await page.goto(home); await expect(card.getByText("It copies another shop’s name.")).toBeVisible(); await row.getByLabel("Your reason").fill("They have the right to it."); await row.getByRole("button", { name: "Let them use it again" }).click(); await expect(row.getByText("Ready to connect")).toBeVisible();
  await page.reload(); page.once("dialog", (x) => x.accept()); await card.getByRole("button", { name: "Remove this address" }).click(); await expect(card).toHaveCount(0); await staff.reload(); await expect(row.getByText("Remove from hosting")).toBeVisible(); await row.getByRole("button", { name: "I’ve taken it out" }).click(); await expect(row).toHaveCount(0);
  await visitor.context().close(); await staff.context().close();
});
