import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromIndia, indiaDay, monthDays, shiftMonth, suggestTime, toIndia } from "./calendar";
import { services } from "./content/services";
import { renderEmail } from "./email/templates";
import { parseEnv } from "./env";
import { errorMessage } from "./errors";
import { money, readEmailLink, safeNext, toCode } from "./format";

const base = { NEXT_PUBLIC_SITE_URL: "https://x.test", NEXT_PUBLIC_SUPABASE_URL: "https://s.test", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "p".repeat(12), SUPABASE_SECRET_KEY: "s".repeat(12), PAYMENT_PROVIDER: "sandbox", SANDBOX_WEBHOOK_SECRET: "w".repeat(32), CRON_SECRET: "c".repeat(16), SMTP_URL: "smtp://localhost", EMAIL_FROM: "a@b.test" };
describe("environment", () => {
  it("allows the sandbox gateway in development and staging only", () => {
    expect(parseEnv({ ...base, APP_ENV: "staging" }).PAYMENT_PROVIDER).toBe("sandbox");
    expect(() => parseEnv({ ...base, APP_ENV: "production" })).toThrow(/not allowed/);
  });
  it("can run without email, but not in production", () => {
    const rest = { ...base, SMTP_URL: "", EMAIL_FROM: "" }; const live = { PAYMENT_PROVIDER: "razorpay", RAZORPAY_KEY_ID: "x", RAZORPAY_KEY_SECRET: "x", RAZORPAY_WEBHOOK_SECRET: "x", APP_ENV: "production" };
    expect(parseEnv({ ...rest, APP_ENV: "staging" }).SMTP_URL).toBeUndefined(); expect(() => parseEnv({ ...rest, SMTP_URL: "smtp://x" })).toThrow(/together/);
    expect(parseEnv({ ...base, ...live }).EMAIL_FROM).toBe("a@b.test"); expect(() => parseEnv({ ...rest, ...live })).toThrow(/required when/);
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
it("makes a code from whatever is typed", () => {
  expect(["Growth", "Growth Plan (2027)", " basic_plan ", "Café+", "प्रीमियम", "a".repeat(60)].map((v) => toCode(v))).toEqual(["growth", "growth-plan-2027", "basic_plan", "cafe", "", "a".repeat(40)]);
  expect(toCode("Extra Seat-pack", "_")).toBe("extra_seat_pack");
});
describe("calendar in India time", () => {
  it("converts both ways and refuses dates that don’t exist", () => {
    expect(fromIndia("2027-01-01T00:15")).toBe("2026-12-31T18:45:00.000Z"); expect(toIndia("2026-12-31T18:45:00Z")).toBe("2027-01-01T00:15"); expect(indiaDay("2026-12-31T18:29:00Z")).toBe("2026-12-31");
    for (const bad of ["2027-02-30T10:00", "2027-01-01", "tomorrow", ""]) expect(fromIndia(bad), bad).toBeNull();
  });
  it("covers a month in whole weeks from Monday", () => {
    for (const [m, first, last, n] of [["2027-02", "2027-02-01", "2027-02-28", 28], ["2026-12", "2026-11-30", "2027-01-03", 35], ["2027-08", "2027-07-26", "2027-09-05", 42]] as const) { const d = monthDays(m); expect([d[0], d.at(-1), d.length]).toEqual([first, last, n]); }
    expect([shiftMonth("2026-12", 1), shiftMonth("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });
  it("suggests ten in the morning, or the next hour once that has passed", () => { const now = new Date("2026-12-28T06:40:00Z"); expect(suggestTime("2026-12-29", now)).toBe("2026-12-29T10:00"); expect(suggestTime("2026-12-28", now)).toBe("2026-12-28T13:00"); });
});
it("names the channel in a posting error", () => { expect(errorMessage({ message: "MEDIA_REQUIRED:Instagram" })).toMatch(/^Instagram needs a picture/); });
describe("a link pasted from an email", () => {
  it("reads Supabase's own link and ours the same way", () => {
    const back = encodeURIComponent("https://ai.test/auth/confirm?next=" + encodeURIComponent("/checkout?plan=a&interval=monthly"));
    const want = { token_hash: "pkce_abcdef123456", type: "signup", next: "/checkout?plan=a&interval=monthly" };
    expect(readEmailLink(` https://ref.supabase.co/auth/v1/verify?token=pkce_abcdef123456&type=signup&redirect_to=${back}\n`)).toEqual(want);
    expect(readEmailLink(`https://ai.test/auth/confirm?next=${encodeURIComponent(want.next)}&token_hash=pkce_abcdef123456&type=signup`)).toEqual(want);
  });
  it("refuses other text, and never sends anyone to another site", () => {
    for (const bad of ["", "hello", "https://ai.test/", "https://ai.test/?token=abc"]) expect(readEmailLink(bad), bad).toBeNull();
    expect(readEmailLink("https://x.test/?token=abc&type=signup&next=//evil.test")!.next).toBe("/app");
  });
});
