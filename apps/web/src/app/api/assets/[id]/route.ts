import { getUser } from "@/lib/session";
import { download, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** A brand's logo or photo. Row level security decides who gets it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const none = new Response(null, { status: 404 });
  if (!UUID.test(id) || !(await getUser())) return none;
  const { data: a } = await (await userClient()).from("brand_assets").select("storage_path, mime").eq("id", id).maybeSingle();
  if (!a) return none;
  try { return new Response(new Blob([new Uint8Array(await download(a.storage_path))]).stream(), { headers: { "content-type": a.mime, "cache-control": "private, max-age=3600" } }); } catch { return none; }
}
