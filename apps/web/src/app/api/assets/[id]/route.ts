import { NextResponse } from "next/server";
import sharp from "sharp";
import { downloadName } from "@/lib/media";
import { linkTo } from "@/lib/media-store";
import { getUser } from "@/lib/session";
import { download, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** A brand's file. Row level security decides who gets it. Videos and other large files are sent by storage, from an address that stops working after an hour. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const none = new Response(null, { status: 404 }); const q = new URL(req.url).searchParams, save = q.has("download");
  if (!UUID.test(id) || !(await getUser())) return none;
  const { data: a } = await (await userClient()).from("brand_assets").select("kind, name, storage_path, mime").eq("id", id).maybeSingle();
  if (!a) return none; const name = downloadName(a.name, a.mime);
  try {
    if (a.kind !== "photo" && a.kind !== "logo") return NextResponse.redirect(await linkTo(a, save ? name : undefined), { status: 307, headers: { "cache-control": "no-store" } });
    const file = await download(a.storage_path); const small = q.has("small") && !save; const body = small ? await sharp(file).resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer() : file;
    return new Response(new Blob([new Uint8Array(body)]).stream(), { headers: { "content-type": small ? "image/webp" : a.mime, "cache-control": "private, max-age=3600", ...(save ? { "content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}` } : {}) } });
  } catch { return none; }
}
