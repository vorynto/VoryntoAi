import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace, type Workspace } from "@/lib/session";
import { activeBrands, getTeam } from "../../tasks/data";
import { getPeople, getStages } from "../crm/data";
/** The workspace, if this person may build automations here. */
export async function automator(slug: string) {
  const w = await getWorkspace(slug); const f = w.feature("module.automation"); if (!f?.has_access || f.release_status === "in_development" || !w.can("automations.manage")) notFound(); return w;
}
/** Everything the editor offers in its lists. */
export async function choices(w: Workspace) {
  const [stages, holders, team, brands, leads] = await Promise.all([getStages(w), getPeople(w), getTeam(w), activeBrands(w), w.db.from("leads").select("id, name, brand_id").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).limit(50)]);
  if (leads.error) throw new Error(leads.error.message); return { stages: stages.map((s) => ({ value: s.id, label: s.name })), holders: holders.options, people: team.options, brands: brands.map((b) => ({ value: b.id, label: b.name })), leads: leads.data };
}
export type Choices = Awaited<ReturnType<typeof choices>>;
