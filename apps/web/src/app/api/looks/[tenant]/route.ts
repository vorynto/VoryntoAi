import { getUser } from "@/lib/session";
import { download, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** A company's own logo, for the people in its workspace. The address ends in the file's id, so a new logo is never an old copy. */
export async function GET(_: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params, none = new Response(null, { status: 404 }); if (!UUID.test(tenant) || !(await getUser())) return none;
  const { data } = await (await userClient()).from("tenant_looks").select("logo_path").eq("tenant_id", tenant).maybeSingle(); // someone who edits it sees it before it is on
  const path = data?.logo_path ?? ((await (await userClient()).rpc("workspace_look", { p_tenant: tenant })).data as { logo: string | null } | null)?.logo; if (!path) return none;
  try { return new Response(new Blob([new Uint8Array(await download(path))]).stream(), { headers: { "content-type": "image/png", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } }); } catch { return none; }
}
