import { PAGE_SLUG } from "@/lib/landing";
import { withinRate } from "@/lib/request";
import { serviceClient } from "@/lib/supabase/server";
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const q = new URL(req.url).searchParams, kind = q.get("kind") ?? "", v = q.get("v") ?? "";
  if (PAGE_SLUG.test(slug) && ["view", "click"].includes(kind) && (await withinRate("page-event", 300, 3600))) { const { error } = await serviceClient().rpc("count_landing_event", { p_slug: slug, p_kind: kind, ...(/^[ab]$/.test(v) && { p_variant: v }) }); if (error) console.error("Page event not counted", error.code); }
  return new Response(null, { status: 204 });
}
