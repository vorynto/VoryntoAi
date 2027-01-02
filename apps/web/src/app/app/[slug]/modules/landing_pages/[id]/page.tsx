import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/copy";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { Badge, Field, Notice, PageHeader, Panel, Table } from "@/components/ui";
import { env } from "@/lib/env";
import { dateTime, number } from "@/lib/format";
import { verdict, type PageContent } from "@/lib/landing";
import { UUID } from "@/lib/studio";
import { uploadAsset } from "../../poster_design/actions";
import { copyPage, deletePage, endTest, restorePage, startTest, unpublishPage } from "../actions";
import { builder, getTotals } from "../data";
import { Editor } from "./editor";
export const metadata = { title: "Landing page" };
export default async function EditPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ restored?: string }> }) {
  const { slug, id } = await params; const { restored } = await searchParams; if (!UUID.test(id)) notFound(); const w = await builder(slug);
  const { data: p, error } = await w.db.from("landing_pages").select("*, brands(name, primary_color, status)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!p) notFound();
  const [assets, forms, versions, tests, totals] = await Promise.all([
    w.db.from("brand_assets").select("id, name, kind").eq("tenant_id", w.tenant.id).eq("brand_id", p.brand_id).in("kind", ["logo", "photo"]).order("created_at", { ascending: false }).limit(200),
    w.db.from("lead_forms").select("id, title, is_open").eq("tenant_id", w.tenant.id).eq("brand_id", p.brand_id).order("created_at", { ascending: false }),
    w.db.from("landing_page_versions").select("id, number, created_at").eq("page_id", id).order("number", { ascending: false }).limit(20), w.db.from("landing_page_tests").select("*").eq("page_id", id).order("started_at", { ascending: false }).limit(6), getTotals(w, id)]);
  const bad = [assets, forms, versions, tests].find((r) => r.error); if (bad) throw new Error(bad.error!.message);
  const now = new Date(); const live = Boolean(p.published_version_id); const site = env().NEXT_PUBLIC_SITE_URL; const url = `${site}/p/${p.slug}`; const t = totals(id); const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="page" value={id} /></>;
  const test = tests.data!.find((x) => x.status === "running"), past = tests.data!.filter((x) => x.status === "ended"), changed = live && p.published_draft !== p.version;
  const content = p.draft as unknown as PageContent; const by = content.sections.some((s) => s.type === "form") ? "enquiries" as const : "clicks" as const; const per = (n: number, of: number) => (of ? `${Math.round((n / of) * 1000) / 10}` : "—");
  const sides = (x: NonNullable<typeof test>) => ({ a: { views: x.views_a, clicks: x.clicks_a, enquiries: x.enquiries_a }, b: { views: x.views_b, clicks: x.clicks_b, enquiries: x.enquiries_b } });
  const compare = (x: NonNullable<typeof test>) => { const s = sides(x); return <Table head={["Version", "Views", by === "clicks" ? "Presses" : "Enquiries", "Per 100 views"]}>{([["As it is", s.a], ["Changed", s.b]] as const).map(([name, v]) => <tr key={name}><td className="font-medium">{name}</td><td>{number(v.views)}</td><td>{number(v[by])}</td><td>{per(v[by], v.views)}</td></tr>)}</Table>; };
  const facts: [string, string][] = [["Views", number(t.views)], ["Call, chat and link presses", number(t.clicks)], ["Enquiries", number(t.enquiries)], ["Enquiries per 100 views", t.views ? number(Math.round((t.enquiries / t.views) * 1000) / 10) : "—"]];
  return (
    <div data-wide><Link href={`/app/${slug}/modules/landing_pages`} className="text-sm font-semibold text-link">All landing pages</Link>
      <div className="mt-2"><PageHeader title={p.name} description={live ? `Live since ${dateTime(p.published_at)}.` : "Only your team can see this draft."} action={<Badge tone={live ? "good" : "neutral"}>{live ? "Live" : "Draft"}</Badge>} /></div>
      {live && <div className="mb-5 flex flex-wrap items-center gap-3 text-sm"><span className="break-all">{url}</span><CopyButton text={url} label="Copy the page link">Copy link</CopyButton><a href={`/p/${p.slug}`} target="_blank" rel="noreferrer noopener" className="font-semibold text-link">Open the page</a>{test ? <Badge tone="good">Testing two versions</Badge> : changed && <Badge tone="warn">Unpublished changes</Badge>}</div>}
      <Editor key={restored ?? ""} slug={slug} page={id} version={p.version} name={p.name} address={p.slug} content={content} live={live} site={site} crm={Boolean(w.feature("module.crm")?.has_access) && w.can("leads.manage")}
        brand={{ name: p.brands!.name, company: w.tenant.name, color: p.brands!.primary_color, logo: assets.data!.find((a) => a.kind === "logo")?.id ?? null }} photos={assets.data!.filter((a) => a.kind === "photo")} forms={forms.data!} />
      <div className="mt-8 grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Last 30 days" description="A view is counted once per browser tab. We don’t record who visited."><dl className="grid grid-cols-2 gap-4">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl></Panel>
        <Panel title="Test two versions" description="Half your visitors see the page as it is, and half see your changes. Keep whichever brings more people.">
          {test ? (() => { const s = sides(test), v = verdict(s.a, s.b, (now.getTime() - Date.parse(test.started_at)) / 86_400_000, by); return <div className="space-y-4">{compare(test)}<Notice tone={v.leader ? "info" : "warn"}>{v.text}</Notice><p className="text-sm text-muted">Running since {dateTime(test.started_at)}. You can edit the draft meanwhile, but not publish it.</p><div className="flex flex-wrap items-start gap-3">{([["b", "Use the changed version"], ["a", "Keep the page as it is"]] as const).map(([keep, label]) => <ActionForm key={keep} action={endTest} confirm={`${label} for everyone and end the test?`}>{hidden}<input type="hidden" name="test" value={test.id} /><input type="hidden" name="keep" value={keep} /><Submit size="sm" variant={keep === (v.leader ?? "b") ? "primary" : "secondary"}>{label}</Submit></ActionForm>)}</div></div>; })()
            : changed ? <ActionForm action={startTest} className="space-y-4">{hidden}<input type="hidden" name="version" value={p.version} /><p className="text-sm">Your saved draft is different from the live page. Start a test to compare them.</p>{content.sections.some((s) => s.type === "testimonials" && s.items.length > 0) && <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="real" className="mt-0.5 size-4 shrink-0" />The customer comments are real, and these customers agreed to be quoted.</label>}<Submit size="sm">Start the test</Submit></ActionForm>
            : <p className="text-sm text-muted">{live ? "Change something above and save the draft. Then start the test here instead of publishing." : "Publish the page first. Then change it and test the changes."}</p>}
          {past.length > 0 && <details className="mt-5 border-t pt-4"><summary className="text-sm font-semibold text-link">Earlier tests</summary><div className="mt-4 space-y-5">{past.map((x) => <div key={x.id}><p className="mb-2 text-sm">{dateTime(x.started_at)} to {dateTime(x.ended_at)}. Kept {x.winner === "b" ? "the changed version" : "the page as it was"}.</p>{compare(x)}</div>)}</div></details>}</Panel>
        <Panel title="Add a photo" description="Saved with your brand, and shown to the public once it is on a published page."><ActionForm action={uploadAsset} resetOnOk className="space-y-3"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={p.brand_id} /><input type="hidden" name="kind" value="photo" /><Field label="Photo" hint="Only upload pictures you have the right to use." htmlFor="photo-file"><ImageInput id="photo-file" name="file" required aria-describedby="photo-file-hint" /></Field><Submit size="sm" variant="secondary" pendingLabel="Uploading…">Upload</Submit></ActionForm></Panel>
        <Panel title="Published versions" description="Bring back an earlier one as your draft. Visitors see it only after you publish again.">{versions.data!.length ? <ul className="-my-2 divide-y">{versions.data!.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span>Version {v.number}, {dateTime(v.created_at)}</span>{v.id === p.published_version_id && <Badge tone="good">Live</Badge>}<ActionForm action={restorePage} confirm="Replace your current draft with this version?">{hidden}<input type="hidden" name="from" value={v.id} /><Submit size="sm" variant="ghost" aria-label={`Use version ${v.number} as the draft`}>Use as draft</Submit></ActionForm></li>)}</ul> : <p className="text-sm text-muted">Nothing published yet.</p>}</Panel>
        <Panel title="More"><div className="flex flex-wrap items-start gap-3"><ActionForm action={copyPage}>{hidden}<Submit size="sm" variant="secondary">Make a copy</Submit></ActionForm>{live && <ActionForm action={unpublishPage} confirm="Take this page offline? Links to it will stop working.">{hidden}<Submit size="sm" variant="secondary">Take offline</Submit></ActionForm>}<ActionForm action={deletePage} confirm="Delete this page and its results for good? Leads it brought in are kept.">{hidden}<Submit size="sm" variant="danger">Delete page</Submit></ActionForm></div></Panel>
      </div>
    </div>
  );
}
