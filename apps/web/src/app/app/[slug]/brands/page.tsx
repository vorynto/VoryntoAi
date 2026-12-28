import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHeader, Panel, StatusBadge, TextField } from "@/components/ui";
import { number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { createBrand } from "../../actions";
export const metadata = { title: "Brands and projects" };
export default async function Brands({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const f = w.feature("brands")!;
  const { data } = await w.db.from("brands").select("id, name, website, status, primary_color, projects(count)").eq("tenant_id", w.tenant.id).order("status").order("name");
  return (
    <>
      <PageHeader title="Brands and projects" description={f.is_unlimited ? "Your plan has no brand limit." : `${number(f.consumed)} of ${number(f.limit_value ?? 0)} brands used.`} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        {data?.length ? <ul className="space-y-3">{data.map((b) => <li key={b.id}><Link href={`/app/${w.tenant.slug}/brands/${b.id}`} className="flex items-center gap-4 rounded-xl border bg-surface p-4 hover:border-brand"><span className="grid size-10 place-items-center rounded-lg text-lg font-bold text-white" style={{ background: b.primary_color ?? "var(--brand-deep)" }} aria-hidden="true">{b.name[0]!.toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block font-semibold">{b.name}</span><span className="block truncate text-sm text-muted">{b.website ?? "No website yet"}</span></span>{b.status === "archived" ? <StatusBadge status="archived" /> : <span className="text-sm whitespace-nowrap text-muted">{(b.projects as unknown as { count: number }[])[0]?.count ?? 0} projects</span>}</Link></li>)}</ul>
          : <Empty title="No brands yet">Add the first one to set its colours and tone of voice.</Empty>}
        {w.can("brands.create") && <Panel title="Add a brand"><ActionForm action={createBrand} resetOnOk className="space-y-4"><input type="hidden" name="slug" value={w.tenant.slug} /><TextField label="Brand name" name="name" required maxLength={120} /><TextField label="Website (optional)" name="website" type="url" placeholder="https://" /><Submit disabled={!f.can_consume}>Add brand</Submit>{f.state === "limit_reached" && <p className="text-sm text-muted">You’ve used every brand in your plan. <Link href={`/app/${w.tenant.slug}/billing`} className="text-link underline">See options</Link></p>}</ActionForm></Panel>}
      </div>
    </>
  );
}
