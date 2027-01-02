import "server-only";
import { after } from "next/server";
import { dispatchEmails } from "@/lib/email/dispatch";
import { ANSWERS, fromGoogle, fromSystem } from "@/lib/lead-intake";
import { withinRate } from "@/lib/request";
import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
const say = (status: number, message = "") => Response.json(message ? { message } : {}, { status });
/** Takes one lead from outside. The database compares the key, so a wrong one and a wrong address look the same. */
export async function takeLead(req: Request, source: string, kind: "google_ads" | "api") {
  if (!UUID.test(source)) return say(401, ANSWERS.unknown![1]);
  if (Number(req.headers.get("content-length")) > 50_000) return say(413, "That is too large.");
  if (!(await withinRate("lead-in", 600, 3600, source))) return say(429, "Too many calls. Try again in an hour.");
  const raw = await req.text(); if (raw.length > 50_000) return say(413, "That is too large.");
  let body: unknown; try { body = JSON.parse(raw); } catch { return say(400, "Send JSON."); }
  const google = kind === "google_ads" ? fromGoogle(body) : null; const lead = google ?? (kind === "api" ? fromSystem(body) : null); if (!lead) return say(400, "That isn’t a lead.");
  const key = google ? google.key : (/^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? "");
  const { data, error } = await serviceClient().rpc("receive_lead", { p_source: source, p_kind: kind, p_key: key, p_external: lead.external, p_lead: lead.lead, p_from: lead.from, p_message: lead.message, p_consent: lead.consent, p_test: lead.test });
  if (error) { console.error("Lead not taken in", error.code); return say(500, "Something went wrong. Try again."); }
  if (data === "ok" || data === "limit") after(() => dispatchEmails());
  const [status, message] = ANSWERS[data] ?? [500, "Something went wrong. Try again."]; return say(status, message);
}
