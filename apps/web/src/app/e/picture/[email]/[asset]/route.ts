import sharp from "sharp";
import { download, inTurn, UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
/** A picture in an email that was sent. PNG or JPEG, because some mail programs can't show WebP. Nobody is counted for opening it. */
export async function GET(_: Request, { params }: { params: Promise<{ email: string; asset: string }> }) {
  const { email, asset } = await params; const none = new Response(null, { status: 404 }); if (!UUID.test(email) || !UUID.test(asset)) return none;
  const { data: path } = await serviceClient().rpc("email_picture", { p_email: email, p_asset: asset }); if (!path) return none;
  try {
    const file = await inTurn(async () => { const img = sharp(await download(path)), clear = (await img.metadata()).hasAlpha, sized = img.resize(1072, 2000, { fit: "inside", withoutEnlargement: true }); return { type: clear ? "image/png" : "image/jpeg", data: await (clear ? sized.png() : sized.jpeg({ quality: 82 })).toBuffer() }; });
    return new Response(new Uint8Array(file.data), { headers: { "content-type": file.type, "cache-control": "public, max-age=604800, s-maxage=604800" } });
  } catch { return none; }
}
