import { readNotice } from "@/lib/email-feedback";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/server";
/* Amazon SNS calls this address when a marketing email bounced or was marked as spam. Without its setting, it doesn't exist. */
const known = new Map<string, string>(); const ask = (url: string) => fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000) });
async function certificate(url: string) { const had = known.get(url); if (had) return had; const r = await ask(url); if (!r.ok) throw new Error(`certificate ${r.status}`); const pem = await r.text(); if (known.size > 20) known.clear(); known.set(url, pem); return pem; }
export async function POST(req: Request) {
  const topic = env().EMAIL_EVENTS_TOPIC; if (!topic) return new Response(null, { status: 404 });
  if (Number(req.headers.get("content-length")) > 300_000) return new Response(null, { status: 413 });
  const body = await req.text(); if (body.length > 300_000) return new Response(null, { status: 413 });
  try {
    const n = await readNotice(body, topic, certificate); if (!n) return new Response(null, { status: 401 });
    if ("confirm" in n) { const r = await ask(n.confirm); if (!r.ok) throw new Error(`confirm ${r.status}`); return new Response(null, { status: 200 }); }
    if (n.feedback) { const { data, error } = await serviceClient().rpc("email_feedback", { p_message: n.feedback.message, p_kind: n.feedback.kind }); if (error) throw new Error(error.code); if (!data) console.warn("email feedback for an unknown message"); }
    return new Response(null, { status: 200 });
  } catch (e) { console.error("email feedback failed", e instanceof Error ? e.message : "unknown"); return new Response(null, { status: 500 }); } // Amazon sends it again after a 500
}
