import { expect, test } from "@playwright/test";
import { sql, unique } from "./helpers";

/** Made by website.spec.ts, which publishes and removes pages at the same time. */
const other = (p: string) => /\bweb-[a-z0-9]{8,}/.test(p);

test("every page in the sitemap loads, has one h1 and a unique title, and links nowhere broken", async ({ page, request }) => {
  test.setTimeout(120_000);
  const xml = await (await request.get("/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname).filter((p) => !other(p));
  expect(paths.length).toBeGreaterThan(20);
  const titles = new Set<string>(), links = new Set<string>();
  for (const p of paths) {
    expect((await page.goto(p, { waitUntil: "domcontentloaded" }))?.status(), p).toBe(200);
    await expect(page.locator("h1"), p).toHaveCount(1);
    titles.add(await page.title());
    for (const h of await page.locator("a[href^='/']").evaluateAll((a) => a.map((x) => x.getAttribute("href")!))) links.add(h.split("#")[0]!);
  }
  expect(titles.size).toBe(paths.length);
  for (const l of links) if (l && !other(l)) expect((await request.get(l)).status(), l).toBeLessThan(400);
});
test("no page scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const p of ["/", "/pricing", "/features", "/ai-agents", "/service/seo", "/industry-solutions", "/contact", "/signup", "/frequently-asked-questions"]) {
    await page.goto(p);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), p).toBeLessThanOrEqual(0);
  }
});
test("the contact form stores an enquiry", async ({ page }) => {
  await sql("delete from app.rate_limits");
  const name = unique("Lead");
  await page.goto("/contact");
  await page.getByLabel(/name/i).first().fill(name);
  await page.getByLabel(/email/i).first().fill("lead@example.test");
  const msg = page.locator("textarea"); if (await msg.count()) await msg.first().fill("We run three clinics in Pune.");
  for (const c of await page.locator("form input[type=checkbox][required]").all()) await c.check();
  await page.locator("form button[type=submit]").click();
  await expect.poll(async () => (await sql("select 1 from website_leads where name = $1", [name])).length).toBe(1);
});
