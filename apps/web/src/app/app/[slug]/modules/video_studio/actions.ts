"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { clip } from "@vorynto/poster/copy";
import { assembleVideo, isVideoShape, ownScript, videoBriefSchema, videoSchema } from "@vorynto/poster/video";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";

/* The database checks permission, brand access, files, limits and approval state for every call here. */
const own = (e: { message?: string; code?: string }) => ({ error: errorMessage(e) });

/** Makes a video from a brief. It always starts with the customer's own words, so there is something to edit whatever the AI does. */
export async function createVideo(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"), shape = str(data, "shape"); if (!brand) return { error: "Choose a brand." }; if (!isVideoShape(shape)) return own({ message: "INVALID_VIDEO" });
  const b = videoBriefSchema.safeParse({ ...Object.fromEntries(["about", "kind", "language", "offer", "audience", "cta", "phone", "website", "place"].map((k) => [k, str(data, k)])), photos: data.getAll("photo").map(String).filter((p) => UUID.test(p)) }); if (!b.success) return { error: b.error.issues[0]!.message };
  const { data: saved, error } = await w.db.rpc("save_video", { p_tenant: w.tenant.id, p_video: null as unknown as string, p_expected: null as unknown as string, p_brand: brand, p_name: str(data, "name").slice(0, 120) || clip(b.data.about.split(/[,.!?।\n]/).find((x) => x.trim()) || b.data.about, 80), p_shape: shape, p_brief: b.data, p_document: assembleVideo(b.data, ownScript(b.data)), p_write: str(data, "mode") === "ai", p_idempotency_key: id(data, "key") ?? randomUUID() });
  if (error) return own(error); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/video_studio/${saved}`);
}
/** Called by the editor. The new revision comes back so it can go on saving. */
export async function saveScenes(slug: string, video: string, revision: string, change: { name: string; shape: string; document: unknown }): Promise<{ error: string } | { revision: string }> {
  const w = await getWorkspace(slug); const d = videoSchema.safeParse(change.document); if (!d.success || !isVideoShape(change.shape) || !UUID.test(video) || !UUID.test(revision)) return own({ message: "INVALID_VIDEO" }); if (!String(change.name).trim()) return { error: "Give the video a name." };
  const { data: v } = await w.db.from("videos").select("brand_id, brief").eq("id", video).eq("tenant_id", w.tenant.id).maybeSingle(); if (!v) return own({ message: "NOT_FOUND" });
  const { error } = await w.db.rpc("save_video", { p_tenant: w.tenant.id, p_video: video, p_expected: revision, p_brand: v.brand_id, p_name: String(change.name).trim().slice(0, 120), p_shape: change.shape, p_brief: v.brief, p_document: d.data, p_write: false, p_idempotency_key: randomUUID() }); if (error) return own(error);
  const { data: now } = await w.db.from("videos").select("revision").eq("id", video).single(); refresh(w.tenant.slug); return { revision: now!.revision };
}
export async function rewriteScript(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: v } = await w.db.from("videos").select("*").eq("id", str(data, "video")).eq("tenant_id", w.tenant.id).maybeSingle(); if (!v) return own({ message: "NOT_FOUND" });
  const { error } = await w.db.rpc("save_video", { p_tenant: w.tenant.id, p_video: v.id, p_expected: str(data, "revision"), p_brand: v.brand_id, p_name: v.name, p_shape: v.shape, p_brief: v.brief, p_document: v.document, p_write: true, p_idempotency_key: randomUUID() }); if (error) return own(error); refresh(w.tenant.slug); return undefined;
}
export async function copyVideo(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data), shape = str(data, "shape"); const { data: v } = await w.db.from("videos").select("*").eq("id", str(data, "video")).eq("tenant_id", w.tenant.id).maybeSingle(); if (!v || !isVideoShape(shape)) return own({ message: "NOT_FOUND" });
  const { data: saved, error } = await w.db.rpc("save_video", { p_tenant: w.tenant.id, p_video: null as unknown as string, p_expected: null as unknown as string, p_brand: v.brand_id, p_name: `${v.name.slice(0, 113)} (copy)`, p_shape: shape, p_brief: v.brief, p_document: v.document, p_write: false, p_idempotency_key: id(data, "key") ?? randomUUID() }); if (error) return own(error); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/video_studio/${saved}`);
}
export async function makeVideo(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("make_video", { p_video: str(data, "video"), p_revision: str(data, "revision") }); if (error) return own(error); refresh(w.tenant.slug); return undefined;
}
export async function cancelVideoWork(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_video_work", { p_video: str(data, "video") }); if (error) return own(error); refresh(w.tenant.slug); return undefined;
}
export async function submitVideo(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("submit_video", { p_video: str(data, "video"), p_render: str(data, "render"), p_note: str(data, "note").slice(0, 1000) }); if (error) return own(error); refresh(w.tenant.slug); return { ok: "Sent for approval." };
}
export async function archiveVideo(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("archive_video", { p_video: str(data, "video") }); if (error) return own(error); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/video_studio`);
}
