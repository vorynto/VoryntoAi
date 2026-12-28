import "server-only";
import type { Workspace } from "@/lib/session";
import type { Channel } from "@/lib/social";
import type { Pictures } from "./picture";
export async function getChannels(w: Workspace): Promise<Channel[]> {
  const { data, error } = await w.db.from("social_channels").select("key, name, max_length, needs_media").order("sort_order"); if (error) throw new Error(error.message); return data;
}
/** Pictures a post may use, by brand: approved posters and uploaded photos. */
export async function getPictures(w: Workspace, brand?: string): Promise<Map<string, Pictures>> {
  let d = w.db.from("designs").select("id, name, brand_id, approved_version_id").eq("tenant_id", w.tenant.id).neq("status", "archived").not("approved_version_id", "is", null).order("updated_at", { ascending: false }).limit(120);
  let a = w.db.from("brand_assets").select("id, name, brand_id").eq("tenant_id", w.tenant.id).eq("kind", "photo").order("created_at", { ascending: false }).limit(300);
  if (brand) { d = d.eq("brand_id", brand); a = a.eq("brand_id", brand); }
  const [posters, photos] = await Promise.all([d, a]); if (posters.error ?? photos.error) throw new Error((posters.error ?? photos.error)!.message);
  const out = new Map<string, Pictures>(); const at = (b: string) => { let v = out.get(b); if (!v) out.set(b, (v = { posters: [], photos: [] })); return v; };
  for (const p of posters.data!) at(p.brand_id).posters.push({ id: p.id, name: p.name, version: p.approved_version_id! });
  for (const p of photos.data!) at(p.brand_id).photos.push({ id: p.id, name: p.name });
  return out;
}
