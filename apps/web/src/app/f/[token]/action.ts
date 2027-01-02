"use server";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
import { isHuman, NOT_HUMAN } from "@/lib/human";
import { withinRate } from "@/lib/request";
import { serviceClient } from "@/lib/supabase/server";
import { consentText, getForm } from "./data";
/* A visitor has no account, so this runs as the server. The database re-checks that the form is open and cleans every field. */
export async function sendEnquiry(_: ActionState, d: FormData): Promise<ActionState> {
  const get = (k: string, n = 200) => String(d.get(k) ?? "").trim().slice(0, n); const token = get("token"); const f = await getForm(token); if (!f) return { error: "This form no longer exists." };
  const thanks = { ok: f.thanks || "Thank you. We’ve received your enquiry and will be in touch." };
  if (d.get("website_url")) return thanks; // honeypot: people never see this field
  if (d.get("consent") !== "on") return { error: errorMessage({ message: "CONSENT_REQUIRED" }) }; if (!get("phone")) return { error: "Enter your phone number." };
  // Mobile networks put many people behind one address, so the limit per connection is generous.
  const slow = { error: "Too many enquiries from this connection. Try again in an hour." };
  if (!(await withinRate("enquiry", 40, 3600)) || !(await withinRate("enquiry-form", 300, 3600, token))) return slow; if (!(await isHuman(d))) return NOT_HUMAN;
  const utm = Object.fromEntries(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].map((k) => [k, get(k, 120)]).filter((x) => x[1]));
  const enquiry = { p_token: token, p_lead: { name: get("name", 120), phone: get("phone", 30), email: get("email", 254), city: get("city", 120), interest: get("interest") }, p_message: get("message", 2000), p_consent: consentText(f), p_utm: utm }; const page = get("page", 60), variant = get("variant", 1);
  const { data, error } = page ? await serviceClient().rpc("submit_landing_page", { p_slug: page, ...enquiry, ...(/^[ab]$/.test(variant) && { p_variant: variant }) }) : await serviceClient().rpc("submit_lead_form", enquiry);
  if (error) return { error: /^(LIMIT_REACHED|FEATURE_LOCKED)/.test(error.message) ? "This form has just closed. Please contact us directly." : errorMessage(error) };
  if (data) after(() => dispatchEmails()); // tell the salesperson now, not at the next scheduled run
  return data ? thanks : { error: "This form has just closed. Please contact us directly." };
}
