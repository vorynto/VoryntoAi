import "server-only";
import { createHash } from "node:crypto";
import { env } from "./env";
import { looksLike } from "./media";
import { BUCKET } from "./studio";
import { serviceClient } from "./supabase/server";
/* Call these only with a row the signed-in user was allowed to read or delete. */
export const MEDIA_BUCKET = "brand-media";
const bucketOf = (kind: string) => (kind === "photo" || kind === "logo" ? BUCKET : MEDIA_BUCKET);
/** The same signed address on our own domain (next.config.ts passes it on). Some internet providers in India block supabase.co, so browsers never go there. */
export const onOurDomain = (signed: string) => { const e = env(); const from = `${new URL(e.NEXT_PUBLIC_SUPABASE_URL).origin}/storage/v1/object/`; if (!signed.startsWith(from)) throw new Error("unexpected storage address"); return `${e.NEXT_PUBLIC_SITE_URL}/files/${signed.slice(from.length)}`; };
/** An address that works for an hour, for playing or downloading a file from the browser. */
export const linkTo = async (a: { kind: string; storage_path: string }, download?: string) => onOurDomain(await storageLink(a, download));
async function storageLink(a: { kind: string; storage_path: string }, download?: string) {
  const { data, error } = await serviceClient().storage.from(bucketOf(a.kind)).createSignedUrl(a.storage_path, 3600, download ? { download } : undefined); if (error) throw new Error("asset_unavailable"); return data.signedUrl;
}
export async function removeFiles(rows: { kind: string; storage_path: string }[]) {
  for (const bucket of [BUCKET, MEDIA_BUCKET]) { const paths = rows.filter((r) => bucketOf(r.kind) === bucket).map((r) => r.storage_path); if (!paths.length) continue; const { error } = await serviceClient().storage.from(bucket).remove(paths); if (error) { console.error("Files not removed", error.message); return false; } }
  return true;
}
/** Reads a stored file once, a piece at a time, to check its size and type and take its fingerprint. */
export async function inspect(a: { kind: string; mime: string; bytes: number; storage_path: string }): Promise<{ hash: string } | { error: string }> {
  const lost = { error: "The upload didn’t finish. Try again." }; let r: Response; try { r = await fetch(await storageLink(a), { cache: "no-store" }); } catch { return lost; } if (!r.ok || !r.body) return lost;
  const hash = createHash("sha256"); let size = 0; let head = new Uint8Array(0); const reader = r.body.getReader();
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > a.bytes) { await reader.cancel(); return lost; } if (head.length < 16) { const both = new Uint8Array(Math.min(16, head.length + value.length)); both.set(head); both.set(value.subarray(0, both.length - head.length), head.length); head = both; } hash.update(value); }
  } catch { return lost; }
  if (size !== a.bytes) return lost; if (!looksLike(a.mime, head)) return { error: "That file isn’t what its name says. Check that it opens on your computer." };
  return { hash: hash.digest("hex") };
}
/** Uploads that were started and never finished. Their space is given back after a day. */
export async function clearStaleUploads() {
  const db = serviceClient(); const { data, error } = await db.from("brand_assets").select("id, kind, storage_path").eq("status", "uploading").lt("created_at", new Date(Date.now() - 86_400_000).toISOString()).limit(200); if (error) throw new Error(error.message); if (!data.length) return 0;
  if (!(await removeFiles(data))) throw new Error("files not removed"); const gone = await db.from("brand_assets").delete().in("id", data.map((a) => a.id)); if (gone.error) throw new Error(gone.error.message); return data.length;
}
/** Finished videos that were replaced, archived, cancelled or never completed. An hour is left in case one was still being stored. */
export async function clearOldVideos() {
  const db = serviceClient(); const { data, error } = await db.from("video_renders").select("id, storage_path").in("status", ["failed", "cancelled", "removed"]).eq("file_gone", false).lt("finished_at", new Date(Date.now() - 3_600_000).toISOString()).limit(200); if (error) throw new Error(error.message); if (!data.length) return 0;
  if (!(await removeFiles(data.flatMap((r) => ["video", "photo"].map((kind) => ({ kind, storage_path: r.storage_path })))))) throw new Error("files not removed"); const done = await db.from("video_renders").update({ file_gone: true }).in("id", data.map((r) => r.id)); if (done.error) throw new Error(done.error.message); return data.length;
}
