import { NextResponse } from "next/server";
import { renderSvg, sceneDocument } from "@vorynto/poster";
import { isVideoShape, videoSchema } from "@vorynto/poster/video";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** Draws one scene of unsaved work for the editor. Nothing is stored. A scene with a clip comes back see-through, to lie over it. */
export async function POST(req: Request) {
  if (!(await getUser()) || Number(req.headers.get("content-length") ?? 0) > 100_000) return NextResponse.json({}, { status: 404 });
  const body = (await req.json().catch(() => null)) as { video?: string; shape?: unknown; scene?: unknown; document?: unknown } | null; const d = videoSchema.safeParse(body?.document), n = Number(body?.scene);
  if (!body || !UUID.test(body.video ?? "") || !d.success || !isVideoShape(body.shape) || !Number.isInteger(n) || n < 0 || n > d.data.scenes.length) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const db = await userClient(); const { data: v } = await db.from("videos").select("tenant_id, brand_id, brands(name, primary_color, secondary_color)").eq("id", body.video!).maybeSingle(); if (!v?.brands) return NextResponse.json({}, { status: 404 });
  const media = d.data.scenes[n]?.media; const [logo, file] = await Promise.all([
    db.from("brand_assets").select("id, width, height").eq("tenant_id", v.tenant_id).eq("brand_id", v.brand_id).eq("kind", "logo").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    media ? db.from("brand_assets").select("kind").eq("tenant_id", v.tenant_id).eq("brand_id", v.brand_id).eq("id", media).maybeSingle() : null]);
  const clip = file?.data?.kind === "video", brand = { name: v.brands.name, primary: v.brands.primary_color, secondary: v.brands.secondary_color, logo: logo.data?.width && logo.data.height ? { id: logo.data.id, width: logo.data.width, height: logo.data.height } : null };
  return NextResponse.json({ svg: renderSvg(sceneDocument(d.data, n, body.shape, brand, clip), (id) => `/api/assets/${id}`, { idPrefix: "scene", clear: clip }), clip }, { headers: { "cache-control": "no-store" } });
}
