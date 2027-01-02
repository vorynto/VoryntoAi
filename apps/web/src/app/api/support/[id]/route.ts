import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { downloadFile, fileResponse } from "@/lib/support-files";
import { userClient } from "@/lib/supabase/server";
/** A file from a support ticket. Row level security decides who gets it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const none = new Response(null, { status: 404 }); if (!UUID.test(id) || !(await getUser())) return none;
  const { data: f } = await (await userClient()).from("support_files").select("storage_path, mime, name").eq("id", id).maybeSingle(); if (!f?.storage_path) return none;
  try { return fileResponse(f, await downloadFile(f.storage_path)); } catch { return none; }
}
