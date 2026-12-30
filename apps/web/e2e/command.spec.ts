import { expect, test } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("command"), owner = `${id}@example.test`, writer = `${id}-w@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`;
let tenant: { id: string; slug: string }, plan = "";
const home = () => `/app/${tenant.slug}/modules/command_center`;
const count = async (t: string) => Number((await sql(`select count(*) n from ${t} where tenant_id = $1`, [tenant.id]))[0]!.n);

test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "growth", `Kaveri ${id}`); await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`);
  await join(tenant.id, await account(writer, "Wasim Writer"), "content_writer"); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer");
  await sql("insert into brands (tenant_id, name) values ($1, 'Kaveri Coffee')", [tenant.id]);
});

test("facts are saved, checked, and shown when a question matches them", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByRole("link", { name: "Add facts" }).click();
  await page.locator("#title-new").fill("Return policy"); await page.locator("#body-new").fill("Bring unopened packs back within 7 days."); await page.locator("#kind-new").selectOption("policy"); await page.getByRole("button", { name: "Add fact" }).click();
  await expect(page.getByRole("heading", { name: "Return policy" })).toBeVisible(); await expect(page.locator("#title-new")).toHaveValue("");
  await sql("update knowledge_facts set checked_at = now() - interval '1 year' where tenant_id = $1", [tenant.id]); await page.reload(); await expect(page.getByText("Check this is still right")).toBeVisible(); await page.getByRole("button", { name: "Still right" }).click(); await expect(page.getByText("Check this is still right")).toHaveCount(0);
  await page.getByText("Edit Return policy").click(); await page.locator("textarea[name=body]").first().fill("Bring unopened packs back within 10 days."); await page.getByRole("button", { name: "Save fact" }).click(); await expect(page.getByText("within 10 days.").first()).toBeVisible();
  await page.goto(home()); await page.getByLabel("What do you need?").fill("What is our return policy?"); await page.getByRole("button", { name: "Make a plan" }).click();
  await expect(page.getByRole("heading", { name: "Saved facts it looked at" })).toBeVisible({ timeout: 20_000 }); await expect(page.getByText("Bring unopened packs back within 10 days.")).toBeVisible(); await expect(page.getByText("No AI credit was used")).toBeVisible();
});

test("a sentence becomes a plan, and nothing is made before it is approved", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByLabel("What do you need?").fill("Make a Diwali poster and a post for Friday, remind me to call the printer tomorrow, add a meeting on Monday to the calendar and send an email to customers"); await page.getByRole("button", { name: "Make a plan" }).click();
  await expect(page.getByRole("heading", { name: "Check the plan" })).toBeVisible({ timeout: 20_000 }); plan = page.url().split("/").at(-1)!;
  const steps = page.getByRole("list", { name: "Steps" }); await expect(steps.getByRole("heading")).toHaveText(["Diwali", "Diwali", "Call the printer", "Meeting"]); await expect(page.getByText("Sending marketing emails isn’t ready in Vorynto AI yet.")).toBeVisible();
  expect([await count("designs"), await count("social_posts"), await count("tasks"), await count("calendar_entries")]).toEqual([0, 0, 0, 0]);
  await page.getByText("Edit step 1").click(); await page.getByLabel("What it’s about").first().fill("Our Diwali sale on filter coffee"); await page.getByLabel("Offer or price").first().fill("₹499 for 500 g"); await page.getByRole("button", { name: "Save step" }).first().click(); await expect(steps.getByText("₹499 for 500 g")).toBeVisible();
  await page.getByRole("button", { name: "Skip step 4" }).click(); await expect(page.getByRole("button", { name: "Put it back step 4" })).toBeVisible(); await expect(page.getByText("3 steps are waiting")).toBeVisible();
});

test("changing the plan in another window stops the approval", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${plan}`); await sql("update commands set version = version + 1 where id = $1", [plan]); await page.getByRole("button", { name: "Approve and start 3 steps" }).click();
  await expect(page.getByText("Someone else changed this after you opened it")).toBeVisible(); expect(await count("tasks")).toBe(0);
});

test("after approval each step is really done, and links to what it made", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/${plan}`); await page.getByRole("button", { name: "Approve and start 3 steps" }).click();
  await expect(page.getByText("Draft is ready")).toHaveCount(2, { timeout: 40_000 }); expect([await count("designs"), await count("social_posts"), await count("tasks"), await count("calendar_entries")]).toEqual([1, 1, 1, 0]);
  await page.getByRole("link", { name: "Draft is ready Open" }).first().click(); await page.waitForURL(/poster_design\/[0-9a-f-]{36}$/); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Diwali");
  await page.goto(home()); await expect(page.getByRole("link", { name: /Make a Diwali poster/ })).toContainText("Done");
});

test("a step with nothing to say has to be finished, and a step that can’t run says why", async ({ page }) => {
  await logIn(page, owner); await page.goto(home()); await page.getByLabel("What do you need?").fill("Make a poster and check our website"); await page.getByRole("button", { name: "Make a plan" }).click();
  await expect(page.getByText("Say what this is about before you approve.")).toBeVisible({ timeout: 20_000 }); await expect(page.getByRole("button", { name: "Approve and start 2 steps" })).toBeDisabled(); await page.getByRole("button", { name: "Skip step 1" }).click();
  await page.getByRole("button", { name: "Approve and start", exact: true }).click(); await expect(page.getByText("This brand has no website yet.")).toBeVisible(); await expect(page.getByText("One step needs your attention.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel the plan" }).click(); await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("roles and companies are kept apart", async ({ page }) => {
  await logIn(page, writer); await page.goto(home()); await page.getByLabel("What do you need?").fill("Make a poster about coffee"); await page.getByRole("button", { name: "Make a plan" }).click(); await expect(page.getByText("Making posters needs a permission your role doesn’t have.")).toBeVisible({ timeout: 20_000 });
  await page.goto(`${home()}/facts`); await expect(page.getByRole("heading", { name: "Return policy" })).toBeVisible(); await expect(page.getByRole("button", { name: "Add fact" })).toHaveCount(0);
  await page.context().clearCookies(); await logIn(page, viewer); await page.goto(home()); await expect(page.getByText("Your role can’t ask for work here.")).toBeVisible(); await page.goto(`${home()}/${plan}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
  await page.context().clearCookies(); await logIn(page, outsider); await page.goto(`${home()}/${plan}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page"); expect(await (await page.request.get(`/api/commands/${plan}`)).json()).toEqual({ status: "gone" });
});
