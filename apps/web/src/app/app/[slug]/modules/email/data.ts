import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace, type Workspace } from "@/lib/session";
import type { Totals } from "@/lib/email-campaigns";
/** The workspace, if this person may write emails here. */
export async function marketer(slug: string) { const w = await getWorkspace(slug), f = w.feature("module.email"); if (!f?.has_access || f.release_status === "in_development" || !w.can("email.manage")) notFound(); return { w, base: `/app/${slug}/modules/email` }; }
export async function getBrands(w: Workspace) { const { data, error } = await w.db.from("brands").select("id, name, website").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"); if (error) throw new Error(error.message); return data; }
/** Whether a worker with an email service is running. */
export async function canSend(w: Workspace) { const { data, error } = await w.db.rpc("email_sending_ready"); if (error) throw new Error(error.message); return data; }
export async function getGroups(w: Workspace, brand: string) { const { data, error } = await w.db.rpc("email_groups", { p_tenant: w.tenant.id, p_brand: brand }); if (error) throw new Error(error.message); return data; }
export async function getTotals(w: Workspace, ids: string[]) {
  if (!ids.length) return new Map<string, Totals>(); const { data, error } = await w.db.rpc("email_totals", { p_tenant: w.tenant.id, p_emails: ids }); if (error) throw new Error(error.message); return new Map<string, Totals>(data.map((t) => [t.email_id, t]));
}
