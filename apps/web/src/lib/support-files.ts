import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { UploadError, type Db } from "./studio";
import { errorMessage } from "./errors";
import { serviceClient } from "./supabase/server";
const BUCKET = "support-files", PDF = "application/pdf";
type Ready = { name: string; mime: string; data: Buffer };

/** Checked before the message is saved, so a bad file never leaves half a ticket behind. Pictures are re-encoded, which strips location and anything hidden in them. */
export async function readFile(d: FormData): Promise<Ready | null> {
  const file = d.get("file"); if (!(file instanceof File) || !file.size) return null;
  if (file.size > 8 * 1024 * 1024) throw new UploadError("Choose a file under 4 MB.");
  const data = Buffer.from(await file.arrayBuffer()), name = (file.name || "file").replace(/[\u0000-\u001f\\/]/g, " ").slice(0, 150);
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return { name, mime: PDF, data };
  try {
    const img = sharp(data, { limitInputPixels: 60_000_000 }); if (!["png", "jpeg", "webp"].includes((await img.metadata()).format ?? "")) throw new Error("format");
    return { name: `${name.replace(/\.[a-z0-9]+$/i, "")}.jpg`, mime: "image/jpeg", data: await img.rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 88 }).toBuffer() };
  } catch { throw new UploadError("We couldn’t read that file. Add a PNG, JPEG, WebP or PDF."); }
}
/** The row comes first and runs as the user, so the database decides whether this message is theirs. Returns what went wrong, if anything did. */
export async function attach(db: Db, message: string, tenant: string, f: Ready | null): Promise<string | null> {
  if (!f) return null; const id = randomUUID();
  const { error } = await db.rpc("add_support_file", { p_id: id, p_message: message, p_name: f.name, p_mime: f.mime, p_bytes: f.data.length }); if (error) return errorMessage(error);
  const service = serviceClient(); const up = await service.storage.from(BUCKET).upload(`${tenant}/${id}`, f.data, { contentType: f.mime });
  if (!up.error) return null;
  console.error("Support file upload failed", up.error.message); await service.from("support_files").delete().eq("id", id); return "The file didn’t upload.";
}
export async function downloadFile(path: string) {
  const { data, error } = await serviceClient().storage.from(BUCKET).download(path); if (error || !data) throw new Error("file_unavailable"); return data;
}
