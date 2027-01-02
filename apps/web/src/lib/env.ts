import "server-only";
import { z } from "zod";
import { readAccount } from "./firebase";

const schema = z
  .object({
    APP_ENV: z.enum(["development", "staging", "production"]).default("development"),
    NEXT_PUBLIC_SITE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
    SUPABASE_SECRET_KEY: z.string().min(10),
    PAYMENT_PROVIDER: z.enum(["sandbox", "razorpay"]),
    SANDBOX_WEBHOOK_SECRET: z.string().optional(),
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
    // Automatic renewals with Razorpay. Turn on only after the checks in docs/BILLING_ARCHITECTURE.md.
    RAZORPAY_AUTOPAY: z.enum(["on", "off"]).optional(),
    CRON_SECRET: z.string().min(16),
    // Outside production the site runs without email: messages wait in the outbox.
    SMTP_URL: z.string().min(5).optional(),
    EMAIL_FROM: z.string().min(3).optional(),
    // Meta's WhatsApp webhook. The address doesn't exist until both are set.
    EMAIL_EVENTS_TOPIC: z.string().regex(/^arn:aws:sns:[a-z0-9-]+:\d{12}:[\w-]+$/).optional(),
    WHATSAPP_APP_SECRET: z.string().min(16).optional(),
    WHATSAPP_VERIFY_TOKEN: z.string().min(16).optional(),
    // The same for Facebook Pages, whose forms send leads.
    META_APP_SECRET: z.string().min(16).optional(),
    META_VERIFY_TOKEN: z.string().min(16).optional(),
    // Companies' own addresses for landing pages: where their DNS points, and (optional) letting our hosting accept them without staff.
    PAGES_TARGET: z.string().regex(/^[a-z0-9.-]+$/).optional(),
    HOSTING_TOKEN: z.string().min(10).optional(),
    HOSTING_PROJECT: z.string().min(3).optional(),
    HOSTING_TEAM: z.string().min(3).optional(),
    // Alerts on phones: the key file from Firebase, pasted whole. The address is only for tests.
    FIREBASE_SERVICE_ACCOUNT: z.string().refine((s) => readAccount(s) !== null, "This isn’t a Firebase key file").optional(),
    FIREBASE_API_URL: z.url().optional(),
  })
  .superRefine((e, ctx) => {
    if (!e.SMTP_URL !== !e.EMAIL_FROM) ctx.addIssue("Set SMTP_URL and EMAIL_FROM together");
    if (!e.WHATSAPP_APP_SECRET !== !e.WHATSAPP_VERIFY_TOKEN) ctx.addIssue("Set WHATSAPP_APP_SECRET and WHATSAPP_VERIFY_TOKEN together");
    if (new Set([!e.HOSTING_TOKEN, !e.HOSTING_PROJECT, !e.HOSTING_TEAM]).size > 1) ctx.addIssue("Set HOSTING_TOKEN, HOSTING_PROJECT and HOSTING_TEAM together");
    if (!e.META_APP_SECRET !== !e.META_VERIFY_TOKEN) ctx.addIssue("Set META_APP_SECRET and META_VERIFY_TOKEN together");
    if (e.APP_ENV === "production" && e.FIREBASE_API_URL) ctx.addIssue("FIREBASE_API_URL is only for tests");
    if (e.APP_ENV === "production" && !e.SMTP_URL) ctx.addIssue("SMTP_URL and EMAIL_FROM are required when APP_ENV=production");
    if (e.PAYMENT_PROVIDER === "sandbox") {
      if (e.APP_ENV === "production") ctx.addIssue("PAYMENT_PROVIDER=sandbox is not allowed when APP_ENV=production");
      if ((e.SANDBOX_WEBHOOK_SECRET?.length ?? 0) < 32) ctx.addIssue("SANDBOX_WEBHOOK_SECRET must be at least 32 characters");
    } else if (!e.RAZORPAY_KEY_ID || !e.RAZORPAY_KEY_SECRET || !e.RAZORPAY_WEBHOOK_SECRET) {
      ctx.addIssue("Razorpay needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET");
    }
  });

export type Env = z.infer<typeof schema>;
export const parseEnv = (source: Record<string, string | undefined>): Env => {
  const cleaned = Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]));
  const r = schema.safeParse(cleaned);
  if (!r.success) throw new Error(`Invalid environment:\n${z.prettifyError(r.error)}`);
  return r.data;
};

let cached: Env | undefined;
export const env = (): Env => (cached ??= parseEnv(process.env));
