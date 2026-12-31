import "server-only";
import { notFound } from "next/navigation";
import { videoSchema } from "@vorynto/poster/video";
import { getWorkspace, type Workspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
export async function getVideo(slug: string, id: string) {
  const w = await getWorkspace(slug); if (!UUID.test(id) || !w.feature("module.video_studio")?.has_access || !w.can("creative.view")) notFound();
  const { data: v, error } = await w.db.from("videos").select("*, brands(name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!v) notFound();
  return { w, v, document: videoSchema.parse(v.document), base: `/app/${slug}/modules/video_studio` };
}
export type Media = { id: string; brand_id: string; kind: "photo" | "video" | "audio"; name: string; rights: string; rights_until: string | null };
/** Everything in the library a video can use. */
export async function getMedia(w: Workspace, brand?: string): Promise<Media[]> {
  let q = w.db.from("brand_assets").select("id, brand_id, kind, name, rights, rights_until").eq("tenant_id", w.tenant.id).eq("status", "ready").in("kind", ["photo", "video", "audio"]).order("created_at", { ascending: false }).limit(600);
  if (brand) q = q.eq("brand_id", brand); const { data, error } = await q; if (error) throw new Error(error.message); return data as Media[];
}
