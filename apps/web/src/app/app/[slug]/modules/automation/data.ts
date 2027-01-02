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
  const mail = w.feature("module.email"), mails = Boolean(mail?.has_access && mail.release_status !== "in_development" && w.can("email.manage")), sends = w.can("leads.export");
  const [stages, holders, team, brands, leads, emails, hooks] = await Promise.all([getStages(w), getPeople(w), getTeam(w), activeBrands(w), w.db.from("leads").select("id, name, brand_id").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).limit(50),
    w.db.from("emails").select("id, name, status, brands(name)").eq("tenant_id", w.tenant.id).eq("follow_up", true).neq("status", "cancelled").order("name").limit(200), w.db.from("webhooks").select("id, name").eq("tenant_id", w.tenant.id).order("name")]);
  const error = leads.error ?? emails.error ?? hooks.error; if (error) throw new Error(error.message); return { stages: stages.map((s) => ({ value: s.id, label: s.name })), holders: holders.options, people: team.options, brands: brands.map((b) => ({ value: b.id, label: b.name })), leads: leads.data!, mails, sends,
    emails: emails.data!.map((e) => ({ value: e.id, label: `${e.name}${brands.length > 1 ? `, ${e.brands?.name}` : ""}${e.status === "approved" ? "" : e.status === "paused" ? " (paused)" : " (not approved yet)"}` })), hooks: hooks.data!.map((h) => ({ value: h.id, label: h.name })) };
}
export type Choices = Awaited<ReturnType<typeof choices>>;
