import { adContentSchema } from "@vorynto/poster/ads";
import { editorRows, trackedLink } from "@/lib/ads";
import { indiaDay } from "@/lib/calendar";
import { toCsv } from "@/lib/leads";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** An approved Google plan as a file for Google Ads Editor. Row level security decides whose plans can be read. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { data: p } = UUID.test(id) && (await getUser()) ? await (await userClient()).from("ad_plans").select("*").eq("id", id).eq("platform", "google_ads").in("status", ["approved", "live"]).maybeSingle() : { data: null };
  if (!p) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(toCsv(editorRows({ ...p, url: trackedLink(p.url, "google_ads", p.name) }, adContentSchema.parse(p.content), indiaDay(new Date()))), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="google-ads-${id.slice(0, 8)}.csv"` } });
}
