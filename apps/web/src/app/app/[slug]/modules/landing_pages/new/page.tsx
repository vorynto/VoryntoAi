import Link from "next/link";
import { Notice, PageHeader, Panel } from "@/components/ui";
import { env } from "@/lib/env";
import { builder } from "../data";
import { NewPage } from "./new-page";
export const metadata = { title: "New landing page" };
export default async function New({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await builder(slug); const { data: brands, error } = await w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"); if (error) throw new Error(error.message);
  return (
    <><Link href={`/app/${slug}/modules/landing_pages`} className="text-sm font-semibold text-link">All landing pages</Link><div className="mt-2"><PageHeader title="New landing page" description="Nothing goes live until you publish it." /></div>
      {brands.length ? <Panel className="max-w-2xl"><NewPage slug={slug} brands={brands} site={env().NEXT_PUBLIC_SITE_URL} /></Panel> : <Notice tone="warn"><Link href={`/app/${slug}/brands`} className="font-semibold underline">Add a brand</Link> first. Every page belongs to one.</Notice>}</>
  );
}
