import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace, type Workspace } from "@/lib/session";
/** The workspace, if this person may build pages here. */
export async function builder(slug: string) {
  const w = await getWorkspace(slug); const f = w.feature("module.landing_pages"); if (!f?.has_access || f.release_status === "in_development" || !w.can("landing_pages.manage")) notFound(); return w;
}
export type Totals = { views: number; clicks: number; enquiries: number };
/** Totals per page for the last 30 days. */
export async function getTotals(w: Workspace, page?: string) {
  const since = new Date(Date.now() + 330 * 60_000 - 29 * 86_400_000).toISOString().slice(0, 10); const all = new Map<string, Totals>();
  for (let from = 0; ; from += 1000) { // the API returns at most 1,000 rows at a time
    let q = w.db.from("landing_page_days").select("page_id, views, clicks, enquiries").eq("tenant_id", w.tenant.id).gte("day", since).order("page_id").order("day").range(from, from + 999); if (page) q = q.eq("page_id", page);
    const { data, error } = await q; if (error) throw new Error(error.message);
    for (const d of data) { const t = all.get(d.page_id) ?? { views: 0, clicks: 0, enquiries: 0 }; all.set(d.page_id, { views: t.views + d.views, clicks: t.clicks + d.clicks, enquiries: t.enquiries + d.enquiries }); }
    if (data.length < 1000) return (id: string): Totals => all.get(id) ?? { views: 0, clicks: 0, enquiries: 0 };
  }
}
