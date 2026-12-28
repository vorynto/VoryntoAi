import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { services } from "./content/services";
import { renderEmail } from "./email/templates";
import { parseEnv } from "./env";
import { money, safeNext } from "./format";

const base = { NEXT_PUBLIC_SITE_URL: "https://x.test", NEXT_PUBLIC_SUPABASE_URL: "https://s.test", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "p".repeat(12), SUPABASE_SECRET_KEY: "s".repeat(12), PAYMENT_PROVIDER: "sandbox", SANDBOX_WEBHOOK_SECRET: "w".repeat(32), CRON_SECRET: "c".repeat(16), SMTP_URL: "smtp://localhost", EMAIL_FROM: "a@b.test" };
describe("environment", () => {
  it("allows the sandbox gateway in development and staging only", () => {
    expect(parseEnv({ ...base, APP_ENV: "staging" }).PAYMENT_PROVIDER).toBe("sandbox");
    expect(() => parseEnv({ ...base, APP_ENV: "production" })).toThrow(/not allowed/);
  });
  it("needs all three Razorpay values", () => { expect(() => parseEnv({ ...base, PAYMENT_PROVIDER: "razorpay", RAZORPAY_KEY_ID: "x", RAZORPAY_KEY_SECRET: "" })).toThrow(/Razorpay needs/); });
});
it("only redirects within the site", () => {
  expect(safeNext("/checkout?plan=a&x=1")).toBe("/checkout?plan=a&x=1");
  for (const bad of ["//evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "/a\nb", "", undefined, 3]) expect(safeNext(bad)).toBe("/app");
});
it("formats rupees the Indian way", () => { expect(money(12345600)).toBe("₹1,23,456"); expect(money(353882)).toBe("₹3,538.82"); });
it("escapes customer text in email and keeps subjects on one line", () => {
  const m = renderEmail("invitation", { company: "<b>A</b>\r\nBcc: x@y.test", invited_by: "\"><script>", token: "t" }, { product: "V", siteUrl: "https://x.test" });
  expect(m.html).not.toMatch(/<script>|<b>A/); expect(m.subject).not.toMatch(/[\r\n]/);
});
it("has a service page for every module in the database, and none that doesn’t exist", () => {
  const dir = new URL("../../../../supabase/migrations/", import.meta.url);
  const ddl = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
  const keys = new Set([...ddl.matchAll(/\('(module\.[a-z_]+)'/g)].map((m) => m[1]!));
  expect(keys.size).toBe(14);
  for (const s of services) expect(keys, s.slug).toContain(s.feature);
  keys.delete("module.command_center"); // described on /agents
  expect(new Set(services.map((s) => s.feature))).toEqual(keys);
});
