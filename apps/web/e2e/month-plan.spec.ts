import { expect, test } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("month"), owner = `${id}@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`;
let tenant: { id: string; slug: string }, plan = ""; const home = () => `/app/${tenant.slug}/modules/social`;
test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "growth", `Kaveri ${id}`); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer"); await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`);
  await sql("insert into brands (tenant_id, name, sells) values ($1, 'Kaveri Coffee', 'Coffee beans and filter powder')", [tenant.id]);
});
test("a month is planned from the company’s own words, and nothing is made before approval", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByRole("link", { name: "Plan a month" }).click(); await expect(page.getByText("AI isn’t available now")).toBeVisible();
  await page.getByLabel("Focus for these posts").fill("Our new filter coffee is here. Come and taste it."); await page.getByLabel("Phone or WhatsApp").fill("+91 98400 12345");
  const week = page.getByRole("group", { name: "Days of the week" }); for (const d of ["Monday", "Wednesday", "Friday"]) await week.getByLabel(d).uncheck(); await page.getByRole("button", { name: "Make the plan" }).click(); await expect(page.getByText("Tick at least one day of the week.")).toBeVisible(); await expect(page.getByLabel("Focus for these posts")).toHaveValue(/filter coffee/);
  await week.getByLabel("Tuesday").check(); await page.getByRole("button", { name: "Make the plan" }).click(); await page.waitForURL(/social\/plan\/[0-9a-f-]{36}$/); plan = page.url().split("/").at(-1)!;
  await expect(page.getByRole("heading", { level: 1, name: "Check the plan" })).toBeVisible(); const posts = page.getByRole("list", { name: "Posts" }).getByRole("listitem");
  await expect(posts.nth(0)).toContainText("Our new filter coffee is here."); await expect(posts.nth(2)).toContainText("Coffee beans and filter powder"); await expect(posts.nth(3)).toContainText("Needs an idea"); await expect(page.getByText("No AI credit was used.")).toBeVisible();
  expect(Number((await sql("select count(*) n from social_posts where tenant_id = $1", [tenant.id]))[0]!.n)).toBe(0);
});
test("change one, skip one, then make the posts", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/plan/${plan}`); const posts = page.getByRole("list", { name: "Posts" }).getByRole("listitem");
  await posts.nth(0).getByText("Change", { exact: false }).first().click(); await posts.nth(0).getByLabel("Offer or price, printed as typed").fill("₹499 for 500 g"); await posts.nth(0).getByRole("button", { name: "Save" }).click(); await expect(posts.nth(0)).toContainText("Prints “₹499 for 500 g”");
  await posts.nth(1).getByRole("button", { name: /^Skip/ }).click(); await expect(posts.nth(1)).toContainText("Skipped");
  await page.getByRole("button", { name: "Make the 2 posts" }).click(); await expect(posts.nth(0).getByText("Draft", { exact: true })).toBeVisible({ timeout: 30_000 }); await expect(posts.nth(2).getByText("Draft", { exact: true })).toBeVisible({ timeout: 30_000 });
  await posts.nth(0).getByRole("link", { name: /^Draft/ }).click(); await expect(page.getByRole("textbox", { name: "Facebook", exact: true })).toHaveValue("Our new filter coffee is here.\n\n₹499 for 500 g\n+91 98400 12345");
  const [n] = await sql("select (select count(*)::int from social_posts where tenant_id = $1) posts, (select coalesce(sum(consumed),0)::int from usage_counters where tenant_id = $1 and feature_key = 'scheduled_posts') used, (select coalesce(sum(consumed),0)::int from usage_counters where tenant_id = $1 and feature_key = 'ai_credits') credits", [tenant.id]); expect(n).toEqual({ posts: 2, used: 2, credits: 0 });
  await page.goto(home()); await expect(page.getByRole("heading", { name: "Plans to finish" })).toBeVisible();
});
test("a viewer can look but not decide, another company sees nothing, and it fits a phone", async ({ page }) => {
  await logIn(page, viewer); await page.goto(`${home()}/plan/${plan}`); await expect(page.getByRole("list", { name: "Posts" })).toBeVisible(); await expect(page.getByRole("button", { name: /Make the|Skip|Cancel/ })).toHaveCount(0); await page.goto(`${home()}/plan`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
  await page.context().clearCookies(); await logIn(page, outsider); await page.goto(`${home()}/plan/${plan}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
  await page.context().clearCookies(); await logIn(page, owner); await page.setViewportSize({ width: 360, height: 740 }); for (const u of [`${home()}/plan`, `${home()}/plan/${plan}`, home()]) { await page.goto(u); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), u).toBeLessThanOrEqual(0); }
});
