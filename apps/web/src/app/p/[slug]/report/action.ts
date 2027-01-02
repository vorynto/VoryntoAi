"use server";
import { after } from "next/server";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
import { isHuman, NOT_HUMAN } from "@/lib/human";
import { withinRate } from "@/lib/request";
import { serviceClient } from "@/lib/supabase/server";
import { REASONS } from "./reasons";
export async function reportPage(_: ActionState, d: FormData): Promise<ActionState> {
  const get = (k: string, n: number) => String(d.get(k) ?? "").trim().slice(0, n); const reason = get("reason", 20), details = get("details", 2000), email = get("email", 254);
  if (!Object.hasOwn(REASONS, reason)) return { error: "Choose what is wrong." }; if (details.length < 10) return { error: errorMessage({ message: "REPORT_DETAILS" }) }; if (email && !z.email().safeParse(email).success) return { error: "Check your email address, or leave it empty." };
  if (!(await withinRate("page-report", 10, 3600))) return { error: "Too many reports from this connection. Try again in an hour." }; if (!(await isHuman(d))) return NOT_HUMAN;
  const { data, error } = await serviceClient().rpc("report_landing_page", { p_slug: get("slug", 60), p_reason: reason, p_details: details, p_email: email }); if (error) return { error: errorMessage(error) };
  if (data) after(() => dispatchEmails()); return data ? { ok: "Thank you. Our team will look at this page." } : { error: "This page isn’t online any more, so there is nothing to report." };
}
