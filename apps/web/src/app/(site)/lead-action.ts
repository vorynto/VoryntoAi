"use server";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { isHuman, NOT_HUMAN } from "@/lib/human";
import { withinRate } from "@/lib/request";
import { serviceClient } from "@/lib/supabase/server";
const schema = z.object({ kind: z.enum(["contact", "demo", "enterprise"]), name: z.string().trim().min(1).max(120), email: z.email().max(254), phone: z.string().trim().max(20), company: z.string().trim().max(120), message: z.string().trim().max(4000), preferred_time: z.string().trim().max(120) });
export async function submitLead(_: ActionState, data: FormData): Promise<ActionState> {
  const thanks = { ok: "Thanks. We’ve received your message and will reply by email." };
  if (data.get("website_url")) return thanks; // honeypot: people never see this field
  const get = (k: string) => String(data.get(k) ?? "");
  const r = schema.safeParse({ kind: get("kind"), name: get("name"), email: get("email"), phone: get("phone"), company: get("company"), message: get("message"), preferred_time: get("preferred_time") });
  if (!r.success) return { error: "Check your name and email address, then try again." };
  if (!(await withinRate("lead", 5, 3600))) return { error: "Too many messages from this connection. Try again in an hour." };
  if (!(await isHuman(data))) return NOT_HUMAN;
  const { error } = await serviceClient().from("website_leads").insert(r.data);
  if (error) { console.error("Lead insert failed", error.code); return { error: "We couldn’t save your message. Try again in a moment." }; }
  return thanks;
}
