import { after } from "next/server";
import { dispatchEmails } from "@/lib/email/dispatch";
import { env } from "@/lib/env";
import { answerChallenge, signedJson } from "@/lib/meta-webhook";
import { serviceClient } from "@/lib/supabase/server";
import { readWebhook } from "@/lib/whatsapp";
/* Meta calls this address. Without its secrets set, it doesn't exist. */
export const GET = (req: Request) => answerChallenge(req, env().WHATSAPP_VERIFY_TOKEN);
export async function POST(req: Request) {
  const got = await signedJson(req, env().WHATSAPP_APP_SECRET); if (got instanceof Response) return got;
  const news = readWebhook(got.json); if (!news) return new Response(null, { status: 200 });
  const db = serviceClient(); let failed = false;
  for (const m of news.messages) { const { error } = await db.rpc("receive_whatsapp", { p_phone_number_id: m.to, p_contact: m.contact as string, p_phone: m.phone as string, p_name: m.name, p_id: m.id, p_kind: m.kind, p_body: m.body, p_at: m.at }); if (error) { failed = true; console.error("whatsapp receive failed", error.code); } }
  for (const d of news.deliveries) { const { error } = await db.rpc("whatsapp_delivery", { p_id: d.id, p_status: d.status, p_error: d.error as string }); if (error) { failed = true; console.error("whatsapp delivery failed", error.code); } }
  for (const t of news.templates) { const { error } = await db.rpc("whatsapp_template_news", { p_waba: t.waba, p_provider_id: t.id, p_name: t.name, p_status: t.status, p_category: t.category, p_reason: t.reason }); if (error) { failed = true; console.error("whatsapp template failed", error.code); } }
  after(() => dispatchEmails());
  return new Response(null, { status: failed ? 500 : 200 }); // Meta sends it again after a 500, and what we already have is skipped
}
