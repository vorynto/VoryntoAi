import sharp from "sharp";
import { renderSvg } from "@vorynto/poster";
import { getUser } from "@/lib/session";
import { loadImages, parseDocument, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** A small picture of one saved version. Versions never change, so the browser can keep it. */
export async function GET(req: Request, { params }: { params: Promise<{ version: string }> }) {
  const { version } = await params; const none = new Response(null, { status: 404 });
  if (!UUID.test(version) || !(await getUser())) return none;
  const db = await userClient(); const { data: v } = await db.from("design_versions").select("tenant_id, document").eq("id", version).maybeSingle();
  const d = v && parseDocument(v.document); if (!v || !d?.success) return none;
  const large = new URL(req.url).searchParams.get("size") === "large";
  const img = await sharp(Buffer.from(renderSvg(d.data, await loadImages(db, v.tenant_id, d.data, "small"))), { unlimited: true }).resize(large ? 1000 : 480, large ? 1000 : 480, { fit: "inside" }).webp({ quality: 86 }).toBuffer();
  return new Response(new Uint8Array(img), { headers: { "content-type": "image/webp", "cache-control": "private, max-age=86400, immutable" } });
}
