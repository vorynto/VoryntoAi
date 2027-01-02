import "server-only";
import nodemailer from "nodemailer";
import type { Branding } from "@/lib/catalog";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/server";
import { renderEmail } from "./templates";

const MAX_ATTEMPTS = 6;
/** Bills come from us, whoever’s branding the team sees. */
const OURS = /^(welcome|payment_|refund_|renewal_|autopay_|subscription_|trial_)/;

/** Sends due outbox mail. Claiming a row pushes its next attempt out, so parallel runs don't double-send and a crash is retried. */
export async function dispatchEmails(limit = 25) {
  const { SMTP_URL, EMAIL_FROM } = env(); if (!SMTP_URL) return { sent: 0, failed: 0, connected: false }; // nothing is claimed, so no attempt is used up
  const db = serviceClient();
  const now = new Date();
  const { data: due } = await db.from("email_outbox").select("*").in("status", ["pending", "sending"]).lte("next_attempt_at", now.toISOString()).order("created_at").limit(limit);
  if (!due?.length) return { sent: 0, failed: 0 };
  const { data: setting } = await db.from("platform_settings").select("value").eq("key", "branding").single();
  const product = (setting?.value as Branding | undefined)?.product_name ?? "Vorynto AI";
  const transport = nodemailer.createTransport(SMTP_URL);
  let sent = 0, failed = 0; const names = new Map<string, string | null>();
  /** A company with its own branding has its name on emails to its team. */
  const nameFor = async (template: string, slug: unknown) => { if (typeof slug !== "string" || OURS.test(template)) return null; if (!names.has(slug)) names.set(slug, (await db.rpc("mail_name", { p_slug: slug })).data || null); return names.get(slug)!; };
  /** A company's customer hears from the brand they booked with, not from us. */
  const brandOf = (template: string, brand: unknown) => (template.startsWith("booking_") && typeof brand === "string" && brand ? brand : null);
  for (const mail of due) {
    const { data: claimed } = await db.from("email_outbox")
      .update({ status: "sending", attempts: mail.attempts + 1, next_attempt_at: new Date(now.getTime() + 10 * 60_000).toISOString() })
      .eq("id", mail.id).eq("attempts", mail.attempts).select("id");
    if (!claimed?.length) continue;
    try {
      const p = mail.payload as { slug?: unknown; brand?: unknown } | null, own = brandOf(mail.template, p?.brand) ?? await nameFor(mail.template, p?.slug), address = EMAIL_FROM!.match(/<([^<>]+)>/)?.[1] ?? EMAIL_FROM!;
      await transport.sendMail({ from: own ? { name: own, address } : EMAIL_FROM, to: mail.recipient, ...renderEmail(mail.template, mail.payload as never, { product: own ?? product, siteUrl: env().NEXT_PUBLIC_SITE_URL }) });
      await db.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null, payload: {} }).eq("id", mail.id); // drop tokens
      sent++;
    } catch (e) {
      failed++;
      const attempts = mail.attempts + 1;
      await db.from("email_outbox").update({
        status: attempts >= MAX_ATTEMPTS ? "failed" : "pending", last_error: String(e).slice(0, 500),
        next_attempt_at: new Date(now.getTime() + 2 ** attempts * 60_000).toISOString(),
      }).eq("id", mail.id);
    }
  }
  return { sent, failed };
}
