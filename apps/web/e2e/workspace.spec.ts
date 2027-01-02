import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { account, join, logIn, sql, unique, workspace } from "./helpers";
/* Calendar, brand guide and website checks. The website under test is a small one served from here, opened by the real worker. */
test.describe.configure({ mode: "serial" });
const id = unique("space"), owner = `${id}@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`; let tenant: { id: string; slug: string }, brand = "", server: Server, site = "", fixed = false;
const words = "We bake bread and cakes in Chennai every morning. ".repeat(20); const home = () => `/app/${tenant.slug}`;
const html = (title: string, body: string) => `<!doctype html><html lang="en"><head>${title && `<title>${title}</title>`}<meta name="viewport" content="width=device-width"><meta name="description" content="About ${title}"></head><body><h1>${title || "Menu"}</h1><p>${words}</p>${body}</body></html>`;
test.beforeAll(async () => {
  const me = await account(owner); tenant = await workspace(me, "growth", `Annam ${id}`); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer"); await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`);
  brand = String((await sql("insert into brands (tenant_id, name) values ($1, 'Annam Bakery') returning id", [tenant.id]))[0]!.id);
  server = createServer((q, s) => { const page = q.url === "/" ? html("Annam Bakery", `<a href="/menu">Menu</a>${fixed ? "" : '<a href="/gone">Old offer</a>'}`) : q.url === "/menu" ? html(fixed ? "Wedding cakes" : "", "") : q.url === "/robots.txt" ? "" : null; s.writeHead(page === null ? 404 : 200, { "content-type": q.url === "/robots.txt" ? "text/plain" : "text/html" }).end(page ?? "missing"); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => { server.close(); });

test("the brand guide is saved with the brand", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/brands/${brand}`); await page.getByLabel("What it sells").fill("Bread and wedding cakes"); await page.getByLabel("Words to avoid").fill("cheap, world class"); await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible(); await page.reload(); await expect(page.getByLabel("What it sells")).toHaveValue("Bread and wedding cakes"); await expect(page.getByLabel("Words to avoid")).toHaveValue("cheap, world class");
});

test("the calendar shows plans, posts, tasks and follow-ups together", async ({ page }) => {
  await sql("insert into tasks (tenant_id, brand_id, title, due_day, priority, repeats, made_by) values ($1,$2,'Order the flour','2027-03-10','normal','none','user')", [tenant.id, brand]); await sql("insert into social_posts (tenant_id, brand_id, title, status, channels, scheduled_at) values ($1,$2,'Hot buns','approved','{facebook}','2027-03-11T04:30:00Z')", [tenant.id, brand]);
  await logIn(page, owner); await page.goto(`${home()}/calendar?month=2027-03`); await page.getByRole("link", { name: "Add to calendar", exact: true }).click(); await page.getByLabel("Title").fill("Women’s Day offer"); await page.getByLabel("Starts").fill("2027-03-06"); await page.getByLabel("Ends").fill("2027-03-01"); await page.getByRole("button", { name: "Add to calendar" }).click();
  await expect(page.getByText("Choose real dates, with the end")).toBeVisible(); await page.getByLabel("Ends").fill("2027-03-08"); await page.getByRole("button", { name: "Add to calendar" }).click(); await page.waitForURL(/calendar\?month=2027-03/);
  const month = page.getByRole("region", { name: "Calendar for March 2027" }).or(page.locator('section[aria-label="Calendar for March 2027"]')); await expect(month.locator("ol.grid").getByRole("link", { name: /Campaign Women’s Day offer/ })).toHaveCount(3); await expect(month.locator("ol.grid").getByRole("link", { name: /Task Order the flour/ })).toHaveCount(1); await expect(month.locator("ol.grid").getByRole("link", { name: /Post, 10:00 am Hot buns/ })).toHaveCount(1);
  await page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: "Tasks" }).click(); await expect(month.getByRole("link", { name: /Women’s Day/ })).toHaveCount(0); await page.getByRole("link", { name: "Everything" }).click();
  await month.locator("ol.grid").getByRole("link", { name: /Women’s Day/ }).first().click(); await expect(page.getByLabel("Ends")).toHaveValue("2027-03-08"); page.once("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Delete" }).click(); await page.waitForURL(/calendar$/); expect(await sql("select 1 from calendar_entries where tenant_id=$1", [tenant.id])).toEqual([]);
});

test("a website is checked, explained, turned into a task, and checked again", async ({ page }) => {
  test.setTimeout(120_000); await logIn(page, owner); await page.goto(`${home()}/modules/seo`); await page.getByLabel("Website", { exact: true }).fill("not a site"); await page.getByRole("button", { name: "Add and check" }).click(); await expect(page.getByText("Enter the website’s address")).toBeVisible();
  await page.getByLabel("Website", { exact: true }).fill(site); await page.getByRole("button", { name: "Add and check" }).click(); await expect(page.getByText("Tick the box to confirm")).toBeVisible(); await page.getByRole("checkbox").check(); await page.getByRole("button", { name: "Add and check" }).click(); await page.waitForURL(/seo\/[0-9a-f-]{36}$/); const at = page.url();
  const links = page.locator("details").filter({ hasText: "Broken links" }); await expect(links).toBeVisible({ timeout: 45_000 }); await links.locator("summary").click(); await expect(links.getByRole("link", { name: "/gone" })).toBeVisible(); await expect(links.getByText("(error 404)")).toBeVisible(); await expect(page.getByText("Pages without a title")).toBeVisible();
  await links.getByRole("button", { name: "Make a task" }).click(); await page.waitForURL(/tasks\/[0-9a-f-]{36}$/); await expect(page.getByRole("heading", { level: 1 })).toContainText("Broken links on 127.0.0.1");
  await page.goto(at); await expect(links.getByText("Has a task")).toBeVisible(); const secure = page.locator("details").filter({ hasText: "isn’t secure" }).first(); await secure.locator("summary").click(); await secure.getByRole("button", { name: "Hide, it doesn’t apply" }).click(); await expect(page.getByText("Hidden (1)")).toBeVisible();
  await page.getByRole("link", { name: "Topics" }).click(); await page.getByLabel("Your topics").fill("wedding cakes\ncatering"); await page.getByRole("button", { name: "Save topics" }).click(); await expect(page.getByText("You changed the list after this check")).toBeVisible();
  fixed = true; await page.getByRole("button", { name: "Check again" }).click(); await expect(page.getByText("No page covers this")).toBeVisible({ timeout: 45_000 }); await expect(page.getByText("In the title", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "What to fix" }).click(); await expect(page.getByText("Fixed since the last check")).toBeVisible(); await page.getByLabel("How often").selectOption("week"); await page.locator("section").filter({ has: page.getByRole("heading", { name: "Check by itself" }) }).getByRole("button", { name: "Save" }).click(); await expect(page.getByText(/Next check: /)).toBeVisible(); await expect(page.getByText("Hidden (1)")).toBeVisible(); await expect(page.locator("details").filter({ hasText: "Broken links" })).toHaveCount(0);
  await page.getByRole("link", { name: "Pages", exact: true }).click(); await expect(page.getByRole("cell", { name: "Wedding cakes" })).toBeVisible();
  // Someone who may only look sees the result without the buttons, and another company sees nothing.
  await page.context().clearCookies(); await logIn(page, viewer); await page.goto(at); await expect(page.getByRole("heading", { level: 1 })).toContainText("127.0.0.1"); for (const b of ["Check again", "Make a task", "Remove website"]) await expect(page.getByRole("button", { name: b })).toHaveCount(0);
  await page.context().clearCookies(); await logIn(page, outsider); await page.goto(at); await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
});

test("a strategy is written, started and measured, and viewers only read it", async ({ page }) => {
  await logIn(page, owner); await page.goto("/app/strategy"); await page.waitForURL(`**${home()}/strategy`); await page.getByRole("link", { name: "New strategy" }).click(); await page.getByLabel("Name").fill("Festival season"); await page.getByLabel("Budget in rupees").fill("50,000"); await page.getByLabel("New leads").fill("20");
  await page.getByLabel("Meta ads: share").fill("70"); await page.getByLabel("Social media: share").fill("40"); await page.getByRole("button", { name: "Create strategy" }).click(); await expect(page.getByText("more than 100%")).toBeVisible(); await expect(page.getByLabel("Name")).toHaveValue("Festival season");
  await page.getByLabel("Social media: share").fill("30"); await page.getByRole("button", { name: "Create strategy" }).click(); await page.waitForURL(/strategy\/[0-9a-f-]{36}$/); await expect(page.getByText("70%, ₹35,000")).toBeVisible(); await expect(page.getByText("Target 20")).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click(); await expect(page.getByText("Active", { exact: true })).toBeVisible(); const at = page.url(); await page.setViewportSize({ width: 360, height: 740 }); for (const u of [at, `${at}/edit`, `${home()}/strategy`, `${home()}/addons`, `${home()}/integrations`, home()]) { await page.goto(u); expect(await page.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(360); }
  await page.context().clearCookies(); await logIn(page, viewer); await page.goto(at); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Festival season"); await expect(page.getByRole("button", { name: /Start|Finish|Delete/ })).toHaveCount(0); await page.goto(`${at}/edit`); await expect(page.getByText("can’t find that page")).toBeVisible();
  await page.context().clearCookies(); await logIn(page, outsider); await page.goto(at); await expect(page.getByText("can’t find that page")).toBeVisible();
});
