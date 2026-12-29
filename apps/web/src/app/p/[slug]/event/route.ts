import { PAGE_SLUG } from "@/lib/landing";
import { withinRate } from "@/lib/request";
import { serviceClient } from "@/lib/supabase/server";
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const kind = new URL(req.url).searchParams.get("kind") ?? "";
  if (PAGE_SLUG.test(slug) && ["view", "click"].includes(kind) && (await withinRate("page-event", 300, 3600))) { const { error } = await serviceClient().rpc("count_landing_event", { p_slug: slug, p_kind: kind }); if (error) console.error("Page event not counted", error.code); }
  return new Response(null, { status: 204 });
}
