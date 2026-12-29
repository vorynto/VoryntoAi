import sharp from "sharp";
import { PAGE_SLUG } from "@/lib/landing";
import { download, UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
/** A picture on a live page. The database gives its location only while a published page shows it. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const none = new Response(null, { status: 404 }); if (!PAGE_SLUG.test(slug) || !UUID.test(id)) return none;
  const wanted = Number(new URL(req.url).searchParams.get("w")); const width = [480, 800, 1200].find((w) => w === wanted) ?? 1200;
  const { data: path } = await serviceClient().rpc("landing_page_asset", { p_slug: slug, p_asset: id }); if (!path) return none;
  // An hour, so a picture disappears soon after its page is taken down.
  try { const file = await sharp(await download(path)).resize(width, width * 2, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(); return new Response(new Uint8Array(file), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=3600, s-maxage=3600" } }); } catch { return none; }
}
