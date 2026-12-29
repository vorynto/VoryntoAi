import { exportFile, FILE_TYPES, type FileType } from "@vorynto/poster";
import { errorMessage } from "@/lib/errors";
import { getUser } from "@/lib/session";
import { inTurn, loadImages, parseDocument, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
const text = (message: string, status: number) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
/** The full-size file. The database hands over the approved version only, and records the download. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; type: string }> }) {
  const { id, type } = await params;
  if (!UUID.test(id) || !Object.hasOwn(FILE_TYPES, type) || !(await getUser())) return text("Not found", 404);
  const db = await userClient(); const { data: row } = await db.from("designs").select("tenant_id").eq("id", id).maybeSingle(); if (!row) return text("Not found", 404);
  const { data, error } = await db.rpc("export_design", { p_design: id, p_file_type: type }); if (error) return text(errorMessage(error), 403);
  const { name, document } = data as { name: string; document: unknown }; const d = parseDocument(document); if (!d.success) return text("This poster can’t be exported.", 422);
  try {
    const images = await loadImages(db, row.tenant_id, d.data, "full"); const file = await inTurn(() => exportFile(d.data, images, type as FileType));
    const base = name.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, "").trim().slice(0, 80) || "poster"; const ext = type === "jpeg" ? "jpg" : type;
    // Streamed, because Vercel refuses larger files in one piece.
    return new Response(new Blob([new Uint8Array(file)]).stream(), { headers: { "content-type": FILE_TYPES[type as FileType], "cache-control": "no-store", "content-disposition": `attachment; filename="poster.${ext}"; filename*=UTF-8''${encodeURIComponent(`${base}.${ext}`)}`, "content-security-policy": "sandbox" } });
  } catch (e) { console.error("Poster export failed", e); return text("We couldn’t make that file. Try again in a moment.", 500); }
}
