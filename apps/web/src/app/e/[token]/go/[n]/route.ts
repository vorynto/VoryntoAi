import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
/** Counts a pressed link once, then opens it. It only ever leads to the address saved in that email. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; n: string }> }) {
  const { token, n } = await params; const none = new Response("This link doesn’t work any more.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } }); if (!UUID.test(token) || !/^\d{1,2}$/.test(n)) return none;
  const { data } = await serviceClient().rpc("follow_email_link", { p_token: token, p_block: Number(n) }); if (!data) return none;
  try { return new Response(null, { status: 302, headers: { location: new URL(data).href, "cache-control": "no-store", "referrer-policy": "no-referrer" } }); } catch { return none; }
}
export const HEAD = () => new Response(null, { status: 200 });
