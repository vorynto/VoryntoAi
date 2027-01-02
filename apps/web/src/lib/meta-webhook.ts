import "server-only";
import { timingSafeEqual } from "node:crypto";
import { verifyHmac } from "@/lib/payments/signature";
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const LARGEST = 3_500_000;
/** Meta asks once whether an address is ours. Without its token set, the address doesn't exist. */
export function answerChallenge(req: Request, token: string | undefined): Response {
  if (!token) return new Response(null, { status: 404 }); const q = new URL(req.url).searchParams;
  if (q.get("hub.mode") !== "subscribe" || !same(q.get("hub.verify_token") ?? "", token)) return new Response(null, { status: 403 });
  return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain", "x-content-type-options": "nosniff" } });
}
/** What Meta sent, or the refusal to answer with. */
export async function signedJson(req: Request, secret: string | undefined): Promise<{ json: unknown } | Response> {
  const no = (status: number) => new Response(null, { status }); if (!secret) return no(404);
  if (Number(req.headers.get("content-length")) > LARGEST) return no(413);
  const body = await req.text(); if (body.length > LARGEST) return no(413); // the signature covers the exact bytes
  if (!verifyHmac(secret, body, req.headers.get("x-hub-signature-256")?.replace(/^sha256=/, ""))) return no(401);
  try { return { json: JSON.parse(body) as unknown }; } catch { return no(400); }
}
