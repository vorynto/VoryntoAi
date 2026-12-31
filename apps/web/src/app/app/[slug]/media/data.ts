import "server-only";
import type { Workspace } from "@/lib/session";
export const canSee = (w: Workspace) => w.can("creative.view") || canChange(w);
export const canChange = (w: Workspace) => w.can("creative.edit") || w.can("video.edit") || w.can("brands.edit") || w.can("landing_pages.manage");
export async function getFolders(w: Workspace) { const { data, error } = await w.db.from("media_folders").select("id, name, brand_id").eq("tenant_id", w.tenant.id).order("name"); if (error) throw new Error(error.message); return data; }
/** Posters, videos, posts and landing pages that use a file, as far as this person may see them. */
export async function usesOf(w: Workspace, asset: string) {
  const root = `/app/${w.tenant.slug}/modules`;
  const [a, b, c, d, v] = await Promise.all([w.db.from("design_versions").select("designs!design_versions_tenant_id_design_id_fkey(id, name)").contains("asset_ids", [asset]).limit(200), w.db.from("social_post_versions").select("social_posts!social_post_versions_tenant_id_post_id_fkey(id, title)").eq("asset_id", asset).limit(200), w.db.from("landing_pages").select("id, name").contains("asset_ids", [asset]).limit(200), w.db.from("landing_page_versions").select("landing_pages!landing_page_versions_tenant_id_page_id_fkey(id, name)").contains("asset_ids", [asset]).limit(200), w.db.from("videos").select("id, name").contains("asset_ids", [asset]).limit(200)]);
  const bad = [a, b, c, d, v].find((r) => r.error); if (bad) throw new Error(bad.error!.message); const all = new Map<string, { what: string; name: string }>();
  for (const x of a.data!) if (x.designs) all.set(`${root}/poster_design/${x.designs.id}`, { what: "Poster", name: x.designs.name });
  for (const x of v.data!) all.set(`${root}/video_studio/${x.id}`, { what: "Video", name: x.name });
  for (const x of b.data!) if (x.social_posts) all.set(`${root}/social/${x.social_posts.id}`, { what: "Post", name: x.social_posts.title });
  for (const x of [...c.data!, ...d.data!.map((v) => v.landing_pages)]) if (x) all.set(`${root}/landing_pages/${x.id}`, { what: "Landing page", name: x.name });
  return [...all].map(([href, v]) => ({ href, ...v }));
}
