import { expect, test } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

/* No model and no advertising account is connected here: a plan has to work from the customer's own words and hand-typed results. */
let owner: { id: string; email: string }, specialist: { id: string; email: string }, shop: { id: string; slug: string };
test.beforeAll(async () => {
  const o = `${unique("ads-owner")}@test.local`, s = `${unique("ads-spec")}@test.local`; owner = { id: await account(o, "Kavya Owner"), email: o }; specialist = { id: await account(s, "Ravi Ads"), email: s };
  shop = await workspace(owner.id, "growth", "Kaveri Coffee Ads"); await join(shop.id, specialist.id, "google_ads_specialist"); await sql("insert into brands (tenant_id, name, website) values ($1,'Kaveri','https://kaveri.example')", [shop.id]);
});

test("a Google ad is planned, approved by someone who may spend, set up by hand and judged on its results", async ({ page, browser }) => {
  await logIn(page, specialist.email); await page.goto(`/app/${shop.slug}/modules/google_ads`); await expect(page.getByText("Your Google account isn’t connected")).toBeVisible(); await page.getByRole("link", { name: "New plan" }).click();
  await page.getByLabel("Describe it").fill("Fresh filter coffee, roasted weekly. Ground for your filter and sent the same day."); await page.getByLabel("Offer or price").fill("20% off till Sunday"); await page.getByLabel("Places").fill("Chennai"); await page.getByLabel("Daily budget in rupees").fill("500"); await expect(page.getByText("₹7,000 over 14 days")).toBeVisible();
  await page.getByLabel("The most a result is worth").fill("200"); await page.getByLabel("Plan name").fill("Filter coffee search"); await page.getByRole("button", { name: "Create the plan" }).click();
  await expect(page.getByRole("heading", { name: "Filter coffee search" })).toBeVisible(); const heads = page.getByLabel("Headlines"); await expect(heads).toHaveValue(/^20% off till Sunday\nKaveri/); await expect(page.getByRole("listitem").filter({ hasText: "Add one more keyword." })).toBeVisible();
  await heads.fill("20% off till Sunday\nKaveri\nThis headline is far too long for Google"); await expect(page.getByText("is 40 characters.")).toBeVisible(); await heads.fill("20% off till Sunday\nKaveri\nFresh filter coffee"); await page.getByLabel("Searches to appear for").fill('"filter coffee powder"\n[coffee beans chennai]'); await page.getByRole("button", { name: "Save the words" }).click();
  await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByText("Someone who can approve and change advertising budgets has to answer.")).toBeVisible(); await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const boss = await (await browser.newContext()).newPage(); await logIn(boss, owner.email); await boss.goto(`/app/${shop.slug}/notifications`); await boss.getByText("Approval needed: Filter coffee search").click(); await expect(boss.getByText("₹500 a day")).toBeVisible(); await expect(boss.getByText("₹7,000")).toBeVisible(); await boss.getByRole("button", { name: "Approve" }).click(); await expect(boss.getByText("Nothing is waiting")).toBeVisible(); await boss.context().close();

  await page.reload(); await expect(page.getByRole("heading", { name: "Set it up in Google Ads" })).toBeVisible(); const id = page.url().split("/").at(-1)!; const csv = await page.request.get(`/api/ads/${id}/csv`); expect(csv.status()).toBe(200); expect(await csv.text()).toContain("Paused"); await expect(page.getByText("utm_campaign=Filter+coffee+search")).toBeVisible();
  await page.getByRole("button", { name: "I’ve started it in Google" }).click(); await expect(page.getByRole("heading", { name: "Enter results" })).toBeVisible();
  const day = (n: number) => new Date(Date.now() + 330 * 60_000 - n * 86_400_000).toISOString().slice(0, 10); await page.getByLabel("First day").fill(day(13)); await page.getByLabel("Last day").fill(day(4)); await page.getByLabel("Amount spent in rupees").fill("4000"); await page.getByLabel("Times shown").fill("9,000"); await page.getByLabel("Clicks").fill("300"); await page.getByRole("textbox", { name: "Results" }).fill("4"); await page.getByRole("button", { name: "Add results" }).click();
  await expect(page.getByText("Results cost more than you wanted")).toBeVisible(); await expect(page.getByText("₹1,000 each from 4 results, against ₹200")).toBeVisible();
  await page.goto(`/app/${shop.slug}/modules/meta_ads`); await expect(page.getByRole("link", { name: "New plan" })).toHaveCount(0);
});

test("changing an approved plan takes the approval away", async ({ page }) => {
  await logIn(page, owner.email); await page.goto(`/app/${shop.slug}/modules/meta_ads/new`); await page.getByLabel("Describe it").fill("Coffee tasting for beginners at our shop"); await page.getByLabel("Daily budget in rupees").fill("300"); await page.getByLabel("Plan name").fill("Tasting"); await page.getByRole("button", { name: "Create the plan" }).click();
  await page.getByRole("button", { name: "Send for approval" }).click(); await page.getByRole("button", { name: "Approve" }).click(); await expect(page.getByRole("heading", { name: "Set it up in Meta Ads Manager" })).toBeVisible();
  await page.getByRole("link", { name: "Change the plan" }).click(); await expect(page.getByText("Changing it means it has to be approved again")).toBeVisible(); await page.getByLabel("Daily budget in rupees").fill("30000"); await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("₹30,000 a day")).toBeVisible(); await expect(page.getByRole("button", { name: "I’ve started it in Meta" })).toHaveCount(0); await expect(page.getByRole("button", { name: "Send for approval" })).toBeVisible();
});
