import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { account, envValue, join, logIn, mailLink, sql, unique, workspace } from "./helpers";

test.describe.configure({ mode: "serial" });
const id = unique("leads"), owner = `${id}@example.test`, seller = `${id}-s@example.test`, other = `${id}-t@example.test`, viewer = `${id}-v@example.test`, outsider = `${id}-x@example.test`;
let tenant: { id: string; slug: string }, sellerId = "", lead = "", form = "";
const home = () => `/app/${tenant.slug}/modules/crm`;
const missing = (p: Page) => expect(p.getByRole("heading", { level: 1 })).toHaveText("We can’t find that page");
const as = async (page: Page, email: string) => { await page.context().clearCookies(); await logIn(page, email); };
const tomorrow = () => new Date(Date.now() + 330 * 60_000 + 86_400_000).toISOString().slice(0, 10);

test.beforeAll(async () => {
  tenant = await workspace(await account(owner), "growth", `Kaveri ${id}`); sellerId = await account(seller, "Sara Seller");
  await join(tenant.id, sellerId, "sales_executive"); await join(tenant.id, await account(other, "Tara Teammate"), "sales_executive"); await join(tenant.id, await account(viewer, "Vani Viewer"), "viewer");
  await workspace(await account(outsider, "Omar Outside"), "growth", `Other ${id}`); await sql("insert into brands (tenant_id, name) values ($1, 'Kaveri Homes')", [tenant.id]);
});

test("a salesperson adds a lead, works it, and can’t add the same person twice", async ({ page }) => {
  await logIn(page, seller); await page.goto(home()); await expect(page.getByText("No leads yet")).toBeVisible(); await expect(page.getByRole("link", { name: "Import" })).toHaveCount(0);
  await page.getByRole("link", { name: "New lead" }).click(); await page.getByLabel("Name", { exact: true }).fill("Priya Nair"); await page.getByRole("button", { name: "Add lead" }).click();
  await expect(page.getByText("Enter a phone number or an email address.")).toBeVisible(); await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Priya Nair");
  await page.getByLabel("Phone").fill("098400 12345"); await page.getByLabel("Interested in").fill("2 BHK"); await page.getByLabel("Value in rupees").fill("45,00,000"); await page.getByRole("button", { name: "Add lead" }).click();
  await page.waitForURL(/crm\/[0-9a-f-]{36}$/); lead = page.url().split("/").at(-1)!; await expect(page.getByText("₹45,00,000")).toBeVisible(); await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href", "https://wa.me/919840012345");
  await page.getByLabel("When").fill(`${tomorrow()}T11:00`); await page.getByLabel("What to do").fill("Send the brochure"); await page.getByRole("button", { name: "Plan it" }).click(); await expect(page.getByRole("button", { name: "Change it" })).toBeVisible();
  await page.getByLabel("Notes").fill("Wants an east-facing flat"); await page.getByLabel("This was the planned follow-up").check(); await page.getByRole("button", { name: "Add to history" }).click(); await expect(page.getByText("Wants an east-facing flat")).toBeVisible(); await expect(page.getByRole("button", { name: "Plan it" })).toBeVisible();
  await page.getByLabel("Where it is now").selectOption({ label: "Lost" }); await page.getByLabel("Why was it lost?").fill("Budget"); await page.getByLabel("Where it is now").selectOption({ label: "Qualified" }); await expect(page.getByLabel("Why was it lost?")).toHaveCount(0); await page.getByRole("button", { name: "Move", exact: true }).click(); await expect(page.getByText("Moved from New to Qualified")).toBeVisible();
  await page.getByText("Edit details").click(); await page.getByLabel("City").fill("Chennai"); await page.getByRole("button", { name: "Save details" }).click(); await expect(page.getByText("Changed city")).toBeVisible();
  await page.goto(`${home()}/new`); await page.getByLabel("Name", { exact: true }).fill("P Nair"); await page.getByLabel("Phone").fill("+91 98400 12345"); await page.getByRole("button", { name: "Add lead" }).click(); await expect(page.getByText("This person was already a lead")).toBeVisible(); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Priya Nair");
});

test("a visitor sends an enquiry from a phone, and it reaches the person whose turn it is", async ({ page, browser }) => {
  await logIn(page, owner); await page.goto(`${home()}/settings`); await page.getByLabel("Sara Seller").check(); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto(`${home()}/forms`); await page.getByLabel("Heading").fill("Book a site visit"); await page.getByLabel(/Choices for/).fill("2 BHK\n3 BHK"); await page.getByRole("button", { name: "Create form" }).click();
  await expect(page.getByRole("button", { name: "Copy the link to Book a site visit" })).toBeVisible(); form = (await page.getByRole("link", { name: "Open the form" }).getAttribute("href"))!; form = new URL(form).pathname;
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, baseURL: "http://localhost:3000" }); const v = await ctx.newPage(); await v.goto(`${form}?utm_campaign=diwali`);
  expect(await v.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await v.getByLabel("Your name").fill("Ravi Kumar"); await v.getByLabel("Phone").fill("9840054321"); await v.getByLabel("What are you interested in?").selectOption("3 BHK"); await v.getByLabel("Message (optional)").fill("Weekends only");
  await v.getByLabel(/may call, message or email me/).check(); await v.getByRole("button", { name: "Send enquiry" }).click(); await expect(v.getByRole("status")).toBeFocused(); await ctx.close();
  // One press makes one lead and one history line.
  expect(await sql("select l.assigned_to, l.campaign, l.source, l.consent, count(a.*)::int n from leads l join lead_activities a on a.lead_id = l.id where l.tenant_id = $1 and l.name = 'Ravi Kumar' group by l.id", [tenant.id])).toEqual([{ assigned_to: sellerId, campaign: "diwali", source: "form", consent: "granted", n: 1 }]);
  // Mail goes out as soon as the enquiry is in. Other tests may have left a queue, so the schedule helps clear it.
  await expect.poll(async () => { await page.request.post("/api/cron/lifecycle", { headers: { authorization: `Bearer ${envValue("CRON_SECRET")}` } }); return (await sql("select 1 from email_outbox where recipient = $1 and status = 'sent'", [seller])).length; }, { timeout: 30_000 }).toBeGreaterThan(0); expect(await mailLink(seller, /New lead: Ravi Kumar/)).toContain(`${home()}/`);
  await page.getByText("Edit", { exact: true }).click(); await page.getByLabel("Open for enquiries").uncheck(); await page.getByRole("button", { name: "Save form" }).click(); await expect(page.getByText("Closed", { exact: true })).toBeVisible(); await page.goto(form); await expect(page.getByText("This form is closed")).toBeVisible();
  expect((await page.goto("/f/000000000000000000000000"))!.status()).toBe(404);
});

test("a CSV goes in with its problems explained, and comes back out", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/import`);
  await page.getByLabel("CSV file").setInputFiles({ name: "fair.csv", mimeType: "text/csv", buffer: Buffer.from('Full name,Mobile,Budget,Remarks\nMeena,9840011111,"50,000",Met at the fair\nPriya again,9840012345,,\nNo Number,,,\n=1+1,9840022222,lots,\nArun,9840033333,,') });
  await expect(page.getByLabel("Where Mobile goes")).toHaveValue("phone"); await expect(page.getByLabel("Where Budget goes")).toHaveValue("value"); await page.getByLabel("Came from").selectOption("event"); await page.getByLabel(/Share them out/).check(); await page.getByRole("button", { name: "Import 5 rows" }).click();
  await expect(page.getByText("2 leads added")).toBeVisible(); await expect(page.getByText(/1 were already open leads.*2 rows were skipped/)).toBeVisible(); await page.getByText("See skipped rows").click(); await expect(page.getByText("Row 4: Enter a phone number or an email address.")).toBeVisible(); await expect(page.getByText("Row 5: Enter the value as an amount in rupees.")).toBeVisible();
  await page.goto(`${home()}?view=list`); const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Download all/ }).click()]); const csv = readFileSync((await d.path())!, "utf8"); expect(d.suggestedFilename()).toMatch(/^leads-.*\.csv$/); expect(csv.trim().split("\r\n")).toHaveLength(5); expect(csv).toContain("Meena,9840011111");
  await page.getByRole("searchbox").fill("98400 11111"); await page.getByRole("button", { name: "Show" }).click(); await expect(page.getByRole("link", { name: /Meena/ })).toBeVisible(); await expect(page.getByRole("link", { name: /Arun/ })).toHaveCount(0);
  await page.getByRole("searchbox").fill('x",id.neq.0),(name'); await page.getByRole("button", { name: "Show" }).click(); await expect(page.getByText("No leads match this search.")).toBeVisible();
});

test("the pipeline can be changed, and reports follow it", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}/settings`); await page.getByRole("button", { name: "Remove Qualified" }).click(); await page.getByRole("button", { name: "Save pipeline" }).click(); await expect(page.getByText("Move the leads out of Qualified before you remove it.")).toBeVisible();
  await page.reload(); await page.getByRole("button", { name: "Add a stage" }).click(); await page.getByLabel("Stage 7").fill("Site visit"); await page.getByRole("button", { name: "Save pipeline" }).click(); await expect.poll(async () => (await sql("select name from lead_stages where tenant_id = $1 and sort_order = 7", [tenant.id]))[0]?.name).toBe("Site visit");
  await page.goto(`${home()}/${lead}`); await page.getByLabel("Where it is now").selectOption({ label: "Converted" }); await page.getByRole("button", { name: "Move", exact: true }).click(); await expect(page.getByText("Moved from Qualified to Converted")).toBeVisible();
  await page.goto(`${home()}/reports`); await expect(page.getByText("₹45,00,000")).toBeVisible(); await expect(page.getByRole("cell", { name: "Enquiry form" })).toBeVisible(); await expect(page.getByRole("cell", { name: "diwali" })).toBeVisible();
});

test("people see only what they should", async ({ page }) => {
  await logIn(page, other); await page.goto(home()); await expect(page.getByText("No leads yet")).toBeVisible(); await page.goto(`${home()}/${lead}`); await missing(page);
  for (const p of ["import", "forms", "settings"]) { await page.goto(`${home()}/${p}`); await missing(page); }
  expect((await page.request.get(`/api/leads/export?workspace=${tenant.slug}`)).status()).toBe(403);
  await as(page, viewer); await page.goto(home()); await expect(page.getByText("Your role doesn’t include leads")).toBeVisible(); await page.goto(`${home()}/${lead}`); await missing(page);
  await as(page, outsider); await page.goto(`${home()}/${lead}`); await missing(page); expect((await page.request.get(`/api/leads/export?workspace=${tenant.slug}`)).status()).toBe(404);
  await page.context().clearCookies(); expect((await page.request.get(`/api/leads/export?workspace=${tenant.slug}`)).status()).toBe(404);
});

test("a manager deletes a lead for good, and every page fits a phone", async ({ page }) => {
  await logIn(page, owner); await page.setViewportSize({ width: 360, height: 740 });
  for (const p of [home(), `${home()}?view=list`, `${home()}/${lead}`, `${home()}/new`, `${home()}/import`, `${home()}/forms`, `${home()}/settings`, `${home()}/reports`, `/app/${tenant.slug}`]) { await page.goto(p); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); await expect(page.locator(".animate-pulse")).toHaveCount(0); expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(360); }
  await page.goto(`${home()}/${lead}`); page.once("dialog", (d) => void d.accept()); await page.getByRole("button", { name: "Delete this lead" }).click(); await page.waitForURL((u) => u.pathname === home()); expect(await sql("select 1 from leads where id = $1", [lead])).toHaveLength(0);
});

test("the best leads come first, with the reasons", async ({ page }) => {
  await logIn(page, owner); await page.goto(`${home()}?view=list`); await page.getByLabel("Score").selectOption("best"); await page.getByRole("button", { name: "Show", exact: true }).click(); await page.waitForURL(/score=best/);
  const shown = page.locator("main li").getByText(/^(Hot|Warm|Cold) \d+$/); await expect(shown.first()).toBeVisible(); const marks = (await shown.allInnerTexts()).map((t) => Number(t.split(" ")[1])); expect(marks).toEqual([...marks].sort((a, b) => b - a));
  await page.locator("main li").filter({ hasText: /(Hot|Warm|Cold) \d+/ }).last().getByRole("link").click(); await page.waitForURL(/crm\/[0-9a-f-]{36}$/); await expect(page.getByRole("heading", { name: "Score" })).toBeVisible(); await expect(page.getByText("An open lead")).toBeVisible();
});
