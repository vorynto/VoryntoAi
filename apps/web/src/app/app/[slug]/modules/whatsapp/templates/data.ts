import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/session";
export async function templatesWorkspace(slug: string, setup = false) {
  const w = await getWorkspace(slug), f = w.feature("module.whatsapp"); if (!f?.has_access || f.release_status === "in_development" || !w.can("whatsapp.view") || (setup && !w.can("integrations.manage"))) notFound(); return w;
}
type W = Awaited<ReturnType<typeof getWorkspace>>;
export async function getNumbers(w: W) { const { data, error } = await w.db.from("whatsapp_numbers").select("id, kind, name, status, brands(name)").eq("tenant_id", w.tenant.id).order("created_at"); if (error) throw new Error(error.message); return data.map((n) => ({ ...n, label: n.kind === "practice" ? `Practice, ${n.brands?.name}` : n.name })); }
/** Approved ones that can be sent now, from one number or for one brand. Real numbers first. */
export async function approvedTemplates(w: W, by: { number: string } | { brand: string }) {
  let q = w.db.from("whatsapp_templates").select("id, title, body, footer, samples, whatsapp_numbers!inner(kind, status)").eq("tenant_id", w.tenant.id).eq("status", "approved").eq("whatsapp_numbers.status", "on"); q = "number" in by ? q.eq("number_id", by.number) : q.eq("brand_id", by.brand);
  const { data, error } = await q.order("title").limit(200); if (error) throw new Error(error.message);
  return data.map(({ whatsapp_numbers: n, ...t }) => ({ ...t, practice: n.kind === "practice" })).sort((a, b) => Number(a.practice) - Number(b.practice));
}
