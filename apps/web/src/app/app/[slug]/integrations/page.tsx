import { TileIcon } from "@/components/icon";
import { Badge, ButtonLink, PageHeader } from "@/components/ui";
import { integrations, STATES } from "@/lib/content/integrations";
import { getWorkspace } from "@/lib/session";
export const metadata = { title: "Integrations" };
export default async function Integrations({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await getWorkspace(slug), base = `/app/${slug}/modules`, has = (k: string) => Boolean(w.feature(`module.${k}`)?.has_access);
  const { count } = has("automation") && w.can("automations.manage") ? await w.db.from("webhooks").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id) : { count: null };
  const places: Record<string, [string, string] | undefined> = {
    "Your own systems": count !== null ? [`${base}/automation/systems`, count ? `Open ${count} ${count === 1 ? "system" : "systems"}` : "Add a system"] : undefined, Spreadsheets: has("crm") && w.can("leads.manage") ? [`${base}/crm/import`, "Import leads"] : undefined,
    "Google lead forms": has("crm") && w.can("leads.manage") ? [`${base}/crm/connections`, "Connect a form"] : undefined, "Website forms": has("crm") && w.can("leads.manage") ? [`${base}/crm/connections`, "Add a connection"] : undefined,
    "Email services": has("email") && w.can("email.manage") ? [`${base}/email/sender`, "Set the sender"] : undefined, "Meta Business": has("meta_ads") && w.can("meta_ads.view") ? [`${base}/meta_ads`, "Plan an ad"] : undefined, "Google Ads": has("google_ads") && w.can("google_ads.view") ? [`${base}/google_ads`, "Plan a campaign"] : undefined,
  };
  return (
    <><PageHeader title="Integrations" description="What your workspace can connect to today, and what comes next. We use each company’s official connection and never ask for your passwords." />
      <ul className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-3">{integrations.filter((x) => x.name !== "Razorpay").map((x) => { const go = places[x.name]; return <li key={x.name} className="card flex flex-col items-start"><TileIcon name={x.icon} /><h2 className="mt-3 mb-2 text-[19px]">{x.name}</h2><Badge tone={STATES[x.state].tone}>{STATES[x.state].label}</Badge><p className="my-3 flex-1 text-sm text-muted">{x.text}</p>{go && <ButtonLink size="sm" variant="secondary" href={go[0]}>{go[1]}</ButtonLink>}</li>; })}</ul></>
  );
}
