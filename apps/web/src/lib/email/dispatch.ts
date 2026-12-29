import "server-only";
import nodemailer from "nodemailer";
import type { Branding } from "@/lib/catalog";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/server";
import { renderEmail } from "./templates";

const MAX_ATTEMPTS = 6;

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
  let sent = 0, failed = 0;
  for (const mail of due) {
    const { data: claimed } = await db.from("email_outbox")
      .update({ status: "sending", attempts: mail.attempts + 1, next_attempt_at: new Date(now.getTime() + 10 * 60_000).toISOString() })
      .eq("id", mail.id).eq("attempts", mail.attempts).select("id");
    if (!claimed?.length) continue;
    try {
      await transport.sendMail({ from: EMAIL_FROM, to: mail.recipient, ...renderEmail(mail.template, mail.payload as never, { product, siteUrl: env().NEXT_PUBLIC_SITE_URL }) });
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
