import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { downloadFile } from "@/lib/support-files";
import { userClient } from "@/lib/supabase/server";
/** A file from a support ticket. Row level security decides who gets it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const none = new Response(null, { status: 404 }); if (!UUID.test(id) || !(await getUser())) return none;
  const { data: f } = await (await userClient()).from("support_files").select("storage_path, mime, name").eq("id", id).maybeSingle(); if (!f?.storage_path) return none;
  // Only our own re-encoded pictures open in the page. Anything else is saved to disk.
  try { return new Response((await downloadFile(f.storage_path)).stream(), { headers: { "content-type": f.mime, "content-disposition": `${f.mime === "image/jpeg" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } }); } catch { return none; }
}
