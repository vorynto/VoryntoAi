import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
type P = { params: Promise<{ token: string }> };
const page = (token: string) => new Response(null, { status: 303, headers: { location: `/e/${token}`, "cache-control": "no-store" } });
/** The button on our page, and the unsubscribe button that mail programs show by themselves (RFC 8058). */
export async function POST(req: Request, { params }: P) {
  const { token } = await params; if (!UUID.test(token)) return new Response(null, { status: 404 }); const choice = await req.formData().then((f) => f.get("choice"), () => null);
  const { error } = await serviceClient().rpc("set_email_choice", { p_token: token, p_on: choice === "start" }); if (error) return new Response("Please try again.", { status: 500 });
  return choice ? page(token) : new Response("You are unsubscribed.", { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
}
export async function GET(_: Request, { params }: P) { const { token } = await params; return UUID.test(token) ? page(token) : new Response(null, { status: 404 }); }
