import { expect, test } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";
/* No model is connected here, so the assistant has to manage with its script alone. */
let owner: { id: string; email: string }, seller: { id: string; email: string }, shop: { id: string; slug: string }; const base = () => `/app/${shop.slug}/modules/voice`;
test.beforeAll(async () => {
  const e = `${unique("vo-owner")}@test.local`, s = `${unique("vo-seller")}@test.local`; owner = { id: await account(e, "Kavya Owner"), email: e }; seller = { id: await account(s, "Ravi Seller"), email: s };
  shop = await workspace(owner.id, "growth", "Kaveri Calls"); await join(shop.id, seller.id, "sales_executive"); await sql("insert into brands (tenant_id, name) values ($1,'Kaveri')", [shop.id]);
  await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.voice',true,'test')", [shop.id]);
});
test("set up an assistant and play the caller to the end", async ({ page }) => {
  await logIn(page, owner.email); await page.goto(base()); await expect(page.getByText("These are practice calls")).toBeVisible(); await page.getByRole("link", { name: "Set up Kaveri" }).click(); await expect(page.getByLabel("Greeting")).toHaveValue("Hello, this is Kaveri.");
  await page.getByLabel("Questions to ask").fill("May I have your name?\nWhich day suits you?"); await page.getByRole("button", { name: "Save and practise" }).click(); await page.getByRole("button", { name: "Someone calls you" }).click();
  const said = page.getByRole("list", { name: "What was said" }), speak = async (t: string) => { await page.getByLabel("What the caller says").fill(t); await page.getByRole("button", { name: "Say it" }).click(); };
  await expect(said.getByText("Hello, this is Kaveri. This is an automated assistant. May I have your name?")).toBeVisible(); await speak("How much is delivery?"); await expect(said.getByText(/someone from our team will call you about it/)).toBeVisible(); await expect(page.getByLabel("What the caller says")).toHaveValue("");
  await speak("Meena"); await expect(said.getByText("Which day suits you?", { exact: true })).toBeVisible(); await speak("Friday"); await expect(page.getByText("The call has ended.")).toBeVisible(); await expect(page.getByRole("definition").filter({ hasText: "Friday" })).toBeVisible(); await expect(page.getByRole("heading", { name: "For your team to answer" })).toBeVisible();
  await page.getByRole("link", { name: "All calls" }).click(); await expect(page.getByText("To follow up")).toBeVisible();
});
test("a call to a lead shows whether it would be allowed", async ({ page }) => {
  await sql("insert into leads (tenant_id, brand_id, name, phone, phone_key, source, stage_id, consent) select $1, b.id, 'Meena', '98400 12345', '919840012345', 'phone', (select id from lead_stages where tenant_id=$1 order by sort_order limit 1), 'unknown' from brands b where b.tenant_id=$1", [shop.id]);
  await logIn(page, owner.email); await page.goto(base()); await page.getByLabel("Phone number").fill("+91 9840012345"); await page.getByRole("button", { name: "Add number" }).click(); await expect(page.getByRole("button", { name: "Remove +91 9840012345" })).toBeVisible();
  page.once("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Stop all calls" }).click(); await expect(page.getByText("All calls are stopped")).toBeVisible();
  await page.getByLabel("Who it calls").selectOption({ label: "Meena" }); await page.getByRole("button", { name: "The assistant calls" }).click(); await expect(page.getByText("A real call wouldn’t have been allowed")).toBeVisible(); await expect(page.getByText(/All calls are stopped\. Their number is on your do-not-call list\. There’s no record that they agreed/)).toBeVisible();
  await page.getByLabel("What they say").fill("Please don't call me again"); await page.getByRole("button", { name: "Say it" }).click(); await expect(page.getByText("Don’t call again")).toBeVisible();
  await page.goto(base()); await page.getByRole("button", { name: "Allow calls again" }).click(); await expect(page.getByText("All calls are stopped")).toHaveCount(0);
});
test("someone who may only read calls can’t start or change them", async ({ page }) => { await logIn(page, seller.email); await page.goto(base()); await expect(page.getByText("Your role can read calls but not start them.")).toBeVisible(); await expect(page.getByRole("button", { name: "Stop all calls" })).toHaveCount(0); await page.goto(`${base()}/setup?brand=${(await sql("select id from brands where tenant_id=$1", [shop.id]))[0]!.id}`); await expect(page.getByRole("heading", { name: /not here|not found|can’t find/i })).toBeVisible(); await expect(page.getByLabel("Greeting")).toHaveCount(0); });
