import Link from "next/link";
import { ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { crm, getBrands } from "../data";
import { ImportForm } from "./import-form";
export const metadata = { title: "Import leads" };
export default async function Import({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.manage"); const [brands, turns, rules] = await Promise.all([getBrands(w), w.db.from("lead_rotation").select("user_id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id), w.db.from("lead_rules").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("is_on", true)]);
  return <><Link href={`/app/${slug}/modules/crm`} className="text-sm font-semibold text-link">Leads</Link><div className="mt-2"><PageHeader title="Import leads" /></div>{brands.length ? <ImportForm slug={slug} brands={brands} sharing={Boolean(turns.count || rules.count)} /> : <Panel><Empty title="Add a brand first">Leads belong to a brand.<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel>}</>;
}
