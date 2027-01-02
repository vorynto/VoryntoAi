import "server-only";
import { randomUUID } from "node:crypto";
import { UploadError, type Db } from "./studio";
import { errorMessage } from "./errors";
import { looksLike, typeOf } from "./media";
import { cleanName, picture, type Ready } from "./support-files";
import { serviceClient } from "./supabase/server";
const BUCKET = "task-files";
/** Pictures are re-encoded, which strips location and anything hidden in them. Everything else is kept as it is, and only ever downloads. */
export async function readTaskFile(d: FormData): Promise<Ready> {
  const file = d.get("file"); if (!(file instanceof File) || !file.size) throw new UploadError("Choose a file first."); if (file.size > 8 * 1024 * 1024) throw new UploadError("Choose a file under 4 MB. Bigger ones fit in the media library.");
  const type = typeOf(file.name), no = "Add a picture, PDF, Word, Excel, CSV or text file."; if (!type || !["photo", "document"].includes(type.kind)) throw new UploadError(no); const data = Buffer.from(await file.arrayBuffer());
  if (type.kind === "photo") { const p = await picture(data, file.name); if (!p) throw new UploadError("We couldn’t read that picture."); return p; }
  if (!looksLike(type.mime, data)) throw new UploadError("That file isn’t what its name says. Check that it opens on your computer."); return { name: cleanName(file.name), mime: type.mime, data };
}
/** The row comes first and runs as the user, so the database decides whether they may add to this task and whether there is room. */
export async function addFile(db: Db, task: string, tenant: string, f: Ready): Promise<string | null> {
  const id = randomUUID(); const { error } = await db.rpc("add_task_file", { p_id: id, p_task: task, p_name: f.name, p_mime: f.mime, p_bytes: f.data.length }); if (error) return errorMessage(error);
  const service = serviceClient(), up = await service.storage.from(BUCKET).upload(`${tenant}/${id}`, f.data, { contentType: f.mime }); if (!up.error) return null;
  console.error("Task file upload failed", up.error.message); const gone = await service.rpc("forget_task_file", { p_file: id }); if (gone.error) console.error(gone.error.message); return "The file didn’t upload. Try again.";
}
export async function readStored(path: string) { const { data, error } = await serviceClient().storage.from(BUCKET).download(path); if (error || !data) throw new Error("file_unavailable"); return data; }
/** After the database let go of them. A file left behind can't be opened by anyone. */
export async function removeStored(paths: string[]) { if (!paths.length) return; const { error } = await serviceClient().storage.from(BUCKET).remove(paths); if (error) console.error("Task files not removed", error.message); }
