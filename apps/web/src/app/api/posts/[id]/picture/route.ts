import { exportFile } from "@vorynto/poster";
import { errorMessage } from "@/lib/errors";
import { getUser } from "@/lib/session";
import { download, inTurn, loadImages, parseDocument, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
const text = (message: string, status: number) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
/** The full-size picture of an approved post, as a JPEG, which every channel takes. The database refuses anything not approved. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!UUID.test(id) || !(await getUser())) return text("Not found", 404);
  const db = await userClient(); const { data: row } = await db.from("social_posts").select("tenant_id").eq("id", id).maybeSingle(); if (!row) return text("Not found", 404);
  const { data, error } = await db.rpc("export_post_picture", { p_post: id }); if (error) return text(errorMessage(error), 403);
  const { name, document, photo } = data as { name: string; document: unknown; photo: string | null };
  try {
    let file: Buffer | Uint8Array;
    if (photo) file = await download(photo);
    else { const d = parseDocument(document); if (!d.success) return text("This poster can’t be exported.", 422); const images = await loadImages(db, row.tenant_id, d.data, "full"); file = await inTurn(() => exportFile(d.data, images, "jpeg")); }
    const base = name.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, "").trim().slice(0, 80) || "post";
    return new Response(new Uint8Array(file), { headers: { "content-type": "image/jpeg", "cache-control": "no-store", "content-disposition": `attachment; filename="post.jpg"; filename*=UTF-8''${encodeURIComponent(`${base}.jpg`)}`, "content-security-policy": "sandbox" } });
  } catch (e) { console.error("Post picture failed", e); return text("We couldn’t make that file. Try again in a moment.", 500); }
}
