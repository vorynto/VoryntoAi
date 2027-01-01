"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { isRights, MAX_FILE, typeOf } from "@/lib/media";
import { inspect, MEDIA_BUCKET, removeFiles } from "@/lib/media-store";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
/* Large files go from the browser to storage in pieces, through our own domain. The row is made first, as the user, so permission and storage space are settled before any file moves. */
type Start = { error: string } | { asset: string; to: { token: string; bucket: string; path: string; mime: string } };
export async function startUpload(slug: string, f: { brand: string; folder: string; rights: string; name: string; bytes: number }): Promise<Start> {
  const w = await getWorkspace(slug); const t = typeOf(f.name); if (!t || t.kind === "photo") return { error: "Choose an MP4, WebM, MOV, MP3, M4A, WAV, PDF, DOCX, XLSX, CSV or TXT file." };
  if (!UUID.test(f.brand)) return { error: "Choose a brand." }; if (!isRights(f.rights)) return { error: "Say what gives you the right to use this file." };
  if (!Number.isSafeInteger(f.bytes) || f.bytes < 1) return { error: "That file is empty." }; if (f.bytes > MAX_FILE) return { error: "Choose a file under 50 MB." };
  const asset = randomUUID(); const { error } = await w.db.from("brand_assets").insert({ id: asset, tenant_id: w.tenant.id, brand_id: f.brand, kind: t.kind, name: f.name.slice(0, 160), mime: t.mime, bytes: f.bytes, folder_id: UUID.test(f.folder) ? f.folder : null, rights: f.rights });
  if (error) return { error: error.code === "23514" ? "We can’t store this kind of file yet." : errorMessage(error) };
  const up = await serviceClient().storage.from(MEDIA_BUCKET).createSignedUploadUrl(`${w.tenant.id}/${f.brand}/${asset}`);
  if (up.error) { console.error("No upload address", up.error.message); await w.db.from("brand_assets").delete().eq("id", asset); return { error: "The upload couldn’t start. Try again." }; }
  return { asset, to: { token: up.data.token, bucket: MEDIA_BUCKET, path: up.data.path, mime: t.mime } };
}
/** Reads what arrived. A file that isn't what was promised is removed. */
export async function finishUpload(slug: string, asset: string): Promise<{ error: string } | { ok: true }> {
  const w = await getWorkspace(slug); if (!UUID.test(asset)) return { error: errorMessage({ code: "42501" }) };
  const { data: a } = await w.db.from("brand_assets").select("id, kind, mime, bytes, storage_path, status, created_by").eq("id", asset).eq("tenant_id", w.tenant.id).maybeSingle(); if (!a || a.created_by !== w.user.id) return { error: errorMessage({ code: "42501" }) }; if (a.status === "ready") return { ok: true };
  const seen = await inspect(a); const done = "hash" in seen ? await serviceClient().rpc("finish_asset", { p_asset: a.id, p_hash: seen.hash }) : null;
  if (done && !done.error) { refresh(w.tenant.slug); return { ok: true }; }
  await drop(w, a.id, a.storage_path); return { error: done?.error ? errorMessage(done.error) : (seen as { error: string }).error };
}
export async function cancelUpload(slug: string, asset: string): Promise<void> {
  const w = await getWorkspace(slug); if (!UUID.test(asset)) return; const { data: a } = await w.db.from("brand_assets").select("id, storage_path").eq("id", asset).eq("tenant_id", w.tenant.id).eq("status", "uploading").eq("created_by", w.user.id).maybeSingle(); if (a) await drop(w, a.id, a.storage_path);
}
async function drop(w: Awaited<ReturnType<typeof getWorkspace>>, asset: string, path: string) { await removeFiles([{ kind: "video", storage_path: path }]); await w.db.from("brand_assets").delete().eq("id", asset); }

export async function saveAsset(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const until = str(d, "rights_until"); if (until && !isDay(until)) return { error: "Choose a real date." };
  const { error } = await w.db.rpc("save_asset", { p_asset: str(d, "asset"), p_name: str(d, "name"), p_about: str(d, "about"), p_tags: str(d, "tags").split(/[,\n]/), p_folder: id(d, "folder") as string, p_rights: isRights(d.get("rights")) ? str(d, "rights") : "unknown", p_rights_note: str(d, "rights_note"), p_rights_until: (until || null) as string });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function deleteFile(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.from("brand_assets").delete().eq("id", str(d, "asset")).eq("tenant_id", w.tenant.id).select("kind, storage_path"); if (error || !data?.length) return { error: errorMessage(error ?? { code: "42501" }) };
  await removeFiles(data); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/media`);
}
export async function saveFolder(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("save_media_folder", { p_tenant: w.tenant.id, p_brand: str(d, "brand"), p_folder: id(d, "folder") as string, p_name: str(d, "name") }); if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/media?brand=${str(d, "brand")}&folder=${data}`);
}
export async function deleteFolder(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_media_folder", { p_folder: str(d, "folder") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/media`);
}
