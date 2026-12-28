import "server-only";
import { z } from "zod";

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
    CRON_SECRET: z.string().min(16),
    SMTP_URL: z.string().min(5),
    EMAIL_FROM: z.string().min(3),
  })
  .superRefine((e, ctx) => {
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
