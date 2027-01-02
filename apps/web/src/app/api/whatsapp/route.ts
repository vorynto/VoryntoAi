import { after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { dispatchEmails } from "@/lib/email/dispatch";
import { env } from "@/lib/env";
import { verifyHmac } from "@/lib/payments/signature";
import { serviceClient } from "@/lib/supabase/server";
import { readWebhook } from "@/lib/whatsapp";
/* Meta calls this address. Without its secrets set, it doesn't exist. */
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export async function GET(req: Request) {
  const token = env().WHATSAPP_VERIFY_TOKEN; if (!token) return new Response(null, { status: 404 }); const q = new URL(req.url).searchParams;
  if (q.get("hub.mode") !== "subscribe" || !same(q.get("hub.verify_token") ?? "", token)) return new Response(null, { status: 403 });
  return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain", "x-content-type-options": "nosniff" } });
}
export async function POST(req: Request) {
  const secret = env().WHATSAPP_APP_SECRET; if (!secret) return new Response(null, { status: 404 });
  if (Number(req.headers.get("content-length")) > 3_500_000) return new Response(null, { status: 413 });
  const body = await req.text(); // the signature covers the exact bytes
  if (body.length > 3_500_000) return new Response(null, { status: 413 });
  if (!verifyHmac(secret, body, req.headers.get("x-hub-signature-256")?.replace(/^sha256=/, ""))) return new Response(null, { status: 401 });
  let json: unknown; try { json = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  const news = readWebhook(json); if (!news) return new Response(null, { status: 200 });
  const db = serviceClient(); let failed = false;
  for (const m of news.messages) { const { error } = await db.rpc("receive_whatsapp", { p_phone_number_id: m.to, p_contact: m.contact as string, p_phone: m.phone as string, p_name: m.name, p_id: m.id, p_kind: m.kind, p_body: m.body, p_at: m.at }); if (error) { failed = true; console.error("whatsapp receive failed", error.code); } }
  for (const d of news.deliveries) { const { error } = await db.rpc("whatsapp_delivery", { p_id: d.id, p_status: d.status, p_error: d.error as string }); if (error) { failed = true; console.error("whatsapp delivery failed", error.code); } }
  for (const t of news.templates) { const { error } = await db.rpc("whatsapp_template_news", { p_waba: t.waba, p_provider_id: t.id, p_name: t.name, p_status: t.status, p_category: t.category, p_reason: t.reason }); if (error) { failed = true; console.error("whatsapp template failed", error.code); } }
  after(() => dispatchEmails());
  return new Response(null, { status: failed ? 500 : 200 }); // Meta sends it again after a 500, and what we already have is skipped
}
