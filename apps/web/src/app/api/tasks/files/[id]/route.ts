import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { fileResponse } from "@/lib/support-files";
import { readStored } from "@/lib/task-files";
import { userClient } from "@/lib/supabase/server";
/** A file from a task. Row level security decides who gets it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const none = new Response(null, { status: 404 }); if (!UUID.test(id) || !(await getUser())) return none;
  const { data: f } = await (await userClient()).from("task_files").select("storage_path, mime, name").eq("id", id).maybeSingle(); if (!f?.storage_path) return none;
  try { return fileResponse(f, await readStored(f.storage_path)); } catch { return none; }
}
