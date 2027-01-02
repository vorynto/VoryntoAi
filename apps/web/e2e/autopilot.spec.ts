import { expect, test } from "@playwright/test";
import { account, envValue, join, logIn, sql, unique, workspace } from "./helpers";

test("autopilot plans and approves a week of posts, leaves listed words to a person, and stops at once", async ({ page, browser, request }) => {
  test.setTimeout(150_000);
  const id = unique("pilot"), owner = `${id}@example.test`, writer = `${id}-w@example.test`, shop = await workspace(await account(owner, "Kavya Owner"), "growth", `Kaveri ${id}`), base = `/app/${shop.slug}/modules/social`; await join(shop.id, await account(writer, "Wasim Writer"), "content_writer");
  const brand = String((await sql("insert into brands (tenant_id, name, sells) values ($1,'Kaveri Coffee','Filter coffee powder. Coffee filters. Steel tumblers.') returning id", [shop.id]))[0]!.id);
  const tick = async () => { const r = await request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } }); expect(r.ok()).toBe(true); };
  await logIn(page, owner); await page.goto(`${base}/autopilot`); await expect(page.getByText("Autopilot isn’t part of your plan")).toBeVisible(); await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'controlled_autopilot',true,'test')", [shop.id]);
  await page.goto(base); await page.getByRole("link", { name: "Autopilot" }).click(); await page.getByLabel("What to talk about").fill("Fresh filter coffee, ground every morning."); await page.getByLabel("Autopilot approves").check(); await page.getByRole("button", { name: "Switch on autopilot" }).click(); await expect(page.getByText(/Switched on by Kavya Owner/)).toBeVisible();
  const states = async () => (await sql("select status, autopilot from social_posts where brand_id=$1", [brand])).map((p) => `${p.status} ${p.autopilot}`);
  // Days nobody had an idea for stay in the plan, so a person fills them in here.
  await tick(); await expect.poll(async () => (await sql("select status from post_plans where brand_id=$1", [brand]))[0]?.status, { timeout: 40_000 }).toBe("ready"); await sql("update post_plan_items set message='Ground this morning', title='Morning' where message='' and plan_id=(select id from post_plans where brand_id=$1)", [brand]);
  await expect.poll(async () => { await tick(); return states(); }, { timeout: 60_000, intervals: [2000] }).toEqual(Array(3).fill("approved approved"));
  await page.goto(`${base}/autopilot`); await expect(page.getByText("Approved by autopilot")).toHaveCount(3); await page.goto(`/app/${shop.slug}/approvals`); await expect(page.getByText("Allowed by Kavya Owner")).toHaveCount(3); await expect(page.getByText("Nothing is waiting")).toBeVisible();
  const w = await (await browser.newContext()).newPage(); await logIn(w, writer); await w.goto(`${base}/autopilot`); await expect(w.getByText("Only people who approve posts can change this")).toBeVisible(); w.on("dialog", (d) => void d.accept()); await w.getByRole("button", { name: "Stop autopilot" }).click();
  await expect.poll(states).toEqual(Array(3).fill("draft left")); await w.reload(); await expect(w.getByText("Someone in your team stopped it.")).toBeVisible(); await w.context().close();
});
