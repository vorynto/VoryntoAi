"use server";
import { redirect } from "next/navigation";
import { createHash, randomUUID } from "node:crypto";
import { briefSchema, format } from "@vorynto/poster/model";
import { resizePoster } from "@vorynto/poster";
import { clip } from "@vorynto/poster/copy";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";
import { OWN_SIZE_HELP, ownSize } from "@/lib/poster-size";
import { isRights } from "@/lib/media";
import { getWorkspace } from "@/lib/session";
import { BUCKET, parseDocument, prepareImage, UploadError } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";

/* The database checks permission, brand access, quota and approval state for every call here. */

export async function requestPoster(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); if (!brand) return { error: "Choose a brand." };
  const b = briefSchema.safeParse({
    ...Object.fromEntries(["message", "objective", "style", "language", "audience", "headline", "offer", "when", "where", "phone", "website", "cta", "terms"].map((k) => [k, str(data, k)])),
    points: str(data, "points").split("\n").map((p) => p.replace(/^[\s•*-]+/, "").trim()).filter(Boolean), photoId: id(data, "photo"), showLogo: data.get("show_logo") === "on",
  });
  if (!b.success) return { error: b.error.issues[0]!.message };
  const size = str(data, "format") === "own" ? ownSize(str(data, "own_width"), str(data, "own_height"), str(data, "own_unit")) : str(data, "format");
  if (!size || !format(size)) return { error: str(data, "format") === "own" ? OWN_SIZE_HELP : "Choose a size." };
  const { data: design, error } = await w.db.rpc("request_poster", {
    p_tenant: w.tenant.id, p_brand: brand, p_design: id(data, "design") as string, p_name: str(data, "name").slice(0, 80) || clip(b.data.headline || b.data.message.split(/[.!?।\n]/).find((x) => x.trim()) || b.data.message, 60),
    p_brief: b.data, p_format: size, p_idempotency_key: id(data, "key") ?? randomUUID(),
  });
  if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/poster_design/${design}`);
}
export async function cancelPoster(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_poster", { p_design: str(data, "design") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Cancelled. It doesn’t count towards your posters." };
}
export async function archivePoster(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("archive_design", { p_design: str(data, "design") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/poster_design`);
}
export async function savePoster(slug: string, design: string, expected: string, document: unknown): Promise<{ error: string } | { version: string }> {
  const w = await getWorkspace(slug); const d = parseDocument(document); if (!d.success) return { error: errorMessage({ message: "INVALID_DOCUMENT" }) };
  const { data: row } = await w.db.from("designs").select("format").eq("id", design).eq("tenant_id", w.tenant.id).maybeSingle(); const f = row && format(row.format);
  if (!f || f.width !== d.data.width || f.height !== d.data.height) return { error: errorMessage({ message: "INVALID_DOCUMENT" }) };
  const { data, error } = await w.db.rpc("save_design_version", { p_design: design, p_expected: expected, p_document: d.data });
  if (error) return { error: errorMessage(error) }; return { version: data }; // The editor refreshes the page itself, once it knows this version is its own.
}
export async function chooseVersion(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("choose_design_version", { p_design: str(data, "design"), p_version: str(data, "version") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
/** Works from the saved poster, so what the browser shows can't put anything else into the new size. */
export async function makeSizes(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const typed = str(data, "own_width").trim() || str(data, "own_height").trim(), own = typed ? ownSize(str(data, "own_width"), str(data, "own_height"), str(data, "own_unit")) : null; if (typed && !own) return { error: OWN_SIZE_HELP };
  const sizes = [...new Set([...data.getAll("format").map(String), ...(own ? [own] : [])])].map(format).filter((f) => f !== undefined); if (!sizes.length) return { error: "Tick at least one size." };
  const { data: d } = await w.db.from("designs").select("id, name, current_version_id").eq("id", str(data, "design")).eq("tenant_id", w.tenant.id).maybeSingle();
  const { data: v } = d?.current_version_id ? await w.db.from("design_versions").select("document").eq("id", d.current_version_id).maybeSingle() : { data: null };
  const doc = parseDocument(v?.document); if (!d?.current_version_id || !doc.success) return { error: errorMessage({ message: "NOT_FOUND" }) };
  const made: string[] = [];
  for (const f of sizes) {
    const { error } = await w.db.rpc("make_poster_size", { p_design: d.id, p_version: d.current_version_id, p_format: f.key, p_name: `${d.name.slice(0, 120)} (${f.name})`, p_document: resizePoster(doc.data, f.key) });
    if (error) { refresh(w.tenant.slug); return { error: `${made.length ? `Made ${made.join(", ")}. ` : ""}${errorMessage(error)}` }; }
    made.push(f.name);
  }
  refresh(w.tenant.slug); return { ok: made.length === 1 ? `${made[0]} is ready. Open it to check it.` : `${made.length} sizes are ready. Open each one to check it.` };
}
export async function submitPoster(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("submit_design", { p_design: str(data, "design"), p_version: str(data, "version"), p_note: str(data, "note").slice(0, 1000) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Sent for approval." };
}
export async function decide(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const approve = data.get("decision") === "approve"; const note = str(data, "note").slice(0, 1000);
  if (!approve && note.length < 3) return { error: "Say what should change, so they know what to do." };
  const { error } = await w.db.rpc("decide_approval", { p_approval: str(data, "approval"), p_approve: approve, p_note: note });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: approve ? data.get("kind") === "ad" ? "Approved. It’s ready to set up." : data.get("kind") === "email" ? "Approved. It can be sent." : data.get("kind") === "post" ? "Approved. It can be posted when it’s due." : "Approved. It’s ready to download." : "Sent back with your note." };
}

export async function uploadAsset(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); const file = data.get("file"); const kind = data.get("kind") === "logo" ? "logo" : "photo";
  if (!brand || !(file instanceof File) || !file.size) return { error: "Choose a file first." };
  let img; try { img = await prepareImage(file, kind); } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  const row = { id: randomUUID(), tenant_id: w.tenant.id, brand_id: brand }, hash = createHash("sha256").update(img.data).digest("hex"), rights = str(data, "rights"), folder = id(data, "folder");
  const same = kind === "photo" ? await w.db.from("brand_assets").select("name").eq("brand_id", brand).eq("kind", kind).eq("hash", hash).limit(1) : null;
  if (same?.data?.length) return { error: `You already have this picture. It’s called “${same.data[0]!.name}”.` };
  // The row comes first: it runs as the user, so permission and storage limits are settled before any file is stored.
  const { error } = await w.db.from("brand_assets").insert({ ...row, kind, name: (file.name || kind).slice(0, 160), mime: img.mime, bytes: img.data.length, width: img.width, height: img.height, ...(same && !same.error ? { hash } : {}), ...(isRights(rights) ? { rights } : {}), ...(folder ? { folder_id: folder } : {}) });
  if (error) return { error: errorMessage(error) };
  const up = await serviceClient().storage.from(BUCKET).upload(`${row.tenant_id}/${row.brand_id}/${row.id}`, img.data, { contentType: img.mime });
  if (up.error) { console.error("Asset upload failed", up.error.message); await w.db.from("brand_assets").delete().eq("id", row.id); return { error: "The upload didn’t finish. Try again." }; }
  refresh(w.tenant.slug); return { ok: kind === "logo" ? "Logo saved. New posters will use it." : "Photo added." };
}
export async function deleteAsset(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: rows, error } = await w.db.from("brand_assets").delete().eq("id", str(data, "asset")).eq("tenant_id", w.tenant.id).select("storage_path");
  if (error || !rows?.length) return { error: errorMessage(error ?? { code: "42501" }) };
  const gone = await serviceClient().storage.from(BUCKET).remove(rows.map((r) => r.storage_path)); if (gone.error) console.error("Asset file not removed", gone.error.message);
  refresh(w.tenant.slug); return { ok: "Deleted." };
}
export async function saveAiSettings(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("set_ai_settings", { p_tenant: w.tenant.id, p_allow_external: data.get("allow_external") === "on" });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
