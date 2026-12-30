import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, Empty, PageHeader, Panel, ReleaseBadge, SelectField, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { siteName } from "@/lib/site-check";
import { activeBrands } from "../../tasks/data";
import Locked from "../[key]/page";
import { addSite } from "./actions";
export const metadata = { title: "SEO" };
export default async function Seo({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const f = w.feature("module.seo");
  if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: "seo" })} />;
  const [{ data, error }, brands] = await Promise.all([w.db.from("sites").select("id, url, brands(name), site_checks(status, created_at, site_issues(severity))").eq("tenant_id", w.tenant.id).order("created_at").order("created_at", { referencedTable: "site_checks", ascending: false }).limit(1, { referencedTable: "site_checks" }), activeBrands(w)]); if (error) throw new Error(error.message);
  const manage = w.can("seo.manage");
  return (
    <><PageHeader title="SEO" description="Check your website, and see what to fix so that people and AI assistants can find and understand it." action={<ReleaseBadge status={f.release_status} />} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        {data.length ? <ul className="space-y-3">{data.map((s) => { const c = s.site_checks[0]; const first = c?.site_issues.filter((i) => i.severity === "high").length ?? 0; return (
          <li key={s.id}><Link href={`/app/${slug}/modules/seo/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface p-4 hover:border-brand"><span className="min-w-0"><span className="block font-semibold break-words">{siteName(s.url)}</span><span className="block text-sm text-muted">{s.brands?.name}{c && `, ${c.status === "running" ? "started" : "checked"} ${dateTime(c.created_at)}`}</span></span>
            {!c ? <Badge>Not checked yet</Badge> : c.status === "running" ? <Badge>Checking</Badge> : c.status === "done" ? (first ? <Badge tone="danger">{first} to fix first</Badge> : <Badge tone="good">Nothing urgent</Badge>) : <Badge tone="warn">Check didn’t finish</Badge>}</Link></li>); })}</ul>
          : <Empty title="No websites yet">{manage ? "Add your website to find out what to fix." : "Someone who manages SEO can add one."}</Empty>}
        {manage && <Panel title="Add a website">{brands.length ? <ActionForm action={addSite} className="space-y-4"><input type="hidden" name="slug" value={slug} />
          <TextField label="Website" name="url" placeholder="example.com" required maxLength={300} autoComplete="url" inputMode="url" /><SelectField label="Brand" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} />
          <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="confirmed" className="mt-0.5 size-4" /><span>This is our website, or its owner lets us check it.</span></label>
          <Submit>Add and check</Submit><p className="text-sm text-muted">We open its public pages slowly and never change anything.</p></ActionForm>
          : <Empty title="Add a brand first"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></Empty>}</Panel>}
      </div></>
  );
}
