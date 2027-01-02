import { env } from "@/lib/env";
import { newLeads } from "@/lib/lead-intake";
import { answerChallenge, signedJson } from "@/lib/meta-webhook";
import { serviceClient } from "@/lib/supabase/server";
/* Meta tells us here that somebody filled in a form on a Page. The worker then reads the answers. Without its secrets set, the address doesn't exist. */
export const GET = (req: Request) => answerChallenge(req, env().META_VERIFY_TOKEN);
export async function POST(req: Request) {
  const got = await signedJson(req, env().META_APP_SECRET); if (got instanceof Response) return got; let failed = false;
  for (const l of newLeads(got.json)) { const { error } = await serviceClient().rpc("meta_lead_news", { p_page: l.page, p_lead: l.lead }); if (error) { failed = true; console.error("meta lead failed", error.code); } }
  return new Response(null, { status: failed ? 500 : 200 }); // Meta sends it again after a 500, and what we already have is skipped
}
