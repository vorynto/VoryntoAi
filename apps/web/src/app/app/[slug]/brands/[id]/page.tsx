import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Empty, Field, PageHeader, Panel, StatusBadge, TextField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { BrandImages } from "../../modules/poster_design/brand-images";
import { createProject, setArchived, updateBrand } from "../../../actions";
export const metadata = { title: "Brand" };
export default async function Brand({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: b } = await w.db.from("brands").select("*").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!b) notFound();
  const { data: projects } = await w.db.from("projects").select("*").eq("brand_id", id).order("status").order("created_at", { ascending: false });
  const edit = w.can("brands.edit"); const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={b.id} /></>;
  const toggle = (table: "brands" | "projects", rowId: string, status: string, small?: boolean) => <ActionForm action={setArchived}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={rowId} /><input type="hidden" name="status" value={status === "active" ? "archived" : "active"} /><Submit variant="secondary" size={small ? "sm" : "md"}>{status === "active" ? "Archive" : "Restore"}</Submit></ActionForm>;
  return (
    <>
      <Link href={`/app/${slug}/brands`} className="text-sm font-semibold text-link">All brands</Link>
      <div className="mt-2"><PageHeader title={b.name} action={edit && toggle("brands", b.id, b.status)} /></div>
      <div className="grid gap-5">
        <Panel title="Brand profile" description="What anyone writing for this brand should know. AI captions and posters follow it too."><ActionForm action={updateBrand}>{hidden}<fieldset disabled={!edit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2"><TextField label="Name" name="name" defaultValue={b.name} required maxLength={120} /><TextField label="Website" name="website" type="url" defaultValue={b.website ?? ""} /></div>
          <Field label="Description" htmlFor="description"><textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={b.description} className="field" /></Field>
          <Field label="Tone of voice" hint="How should this brand sound?" htmlFor="tone_of_voice"><textarea id="tone_of_voice" name="tone_of_voice" rows={2} maxLength={1000} defaultValue={b.tone_of_voice} className="field" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">{([["sells", "What it sells", "Your main products or services.", 1000], ["audience", "Who buys from it", "The people you most want to reach.", 1000], ["strengths", "Why people choose it", "Only things that are true and that you can show.", 1000], ["rules", "Rules to follow", "For example: never promise a cure or a guaranteed return.", 1000], ["words_to_use", "Words to use", "Product names, or how you like things written.", 500], ["words_to_avoid", "Words to avoid", "Separate them with commas. AI writing that contains one is thrown away.", 500]] as const).filter(([name]) => name in b).map(([name, label, hint, max]) =>
            <Field key={name} label={label} hint={hint} htmlFor={name}><textarea id={name} name={name} rows={3} maxLength={max} defaultValue={b[name]} aria-describedby={`${name}-hint`} className="field" /></Field>)}</div>
          <div className="flex gap-6"><Field label="Main colour" htmlFor="primary_color"><input id="primary_color" type="color" name="primary_color" defaultValue={b.primary_color ?? "#0f3d56"} className="h-10 w-20 rounded border" /></Field><Field label="Second colour" htmlFor="secondary_color"><input id="secondary_color" type="color" name="secondary_color" defaultValue={b.secondary_color ?? "#14b8a6"} className="h-10 w-20 rounded border" /></Field></div>
          {edit && <Submit>Save</Submit>}</fieldset></ActionForm></Panel>
        {["module.poster_design", "module.social", "module.landing_pages"].some((m) => w.feature(m)?.has_access) && <BrandImages w={w} brand={b.id} active={b.status === "active"} />}
        <Panel title="Projects" description="Group work by campaign, launch or season.">
          {projects?.length ? <ul className="mb-6 divide-y">{projects.map((p) => <li key={p.id} className="flex items-center justify-between gap-4 py-3"><span><span className="font-medium">{p.name}</span>{p.description && <span className="block text-sm text-muted">{p.description}</span>}</span><span className="flex items-center gap-3">{p.status === "archived" && <StatusBadge status="archived" />}{w.can("projects.edit") && toggle("projects", p.id, p.status, true)}</span></li>)}</ul> : <div className="mb-6"><Empty title="No projects yet" /></div>}
          {w.can("projects.create") && b.status === "active" && <ActionForm action={createProject} resetOnOk className="space-y-4 border-t pt-5"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={b.id} /><div className="grid gap-4 sm:grid-cols-2"><TextField id="project-name" label="Project name" name="name" required maxLength={120} /><TextField id="project-description" label="Description (optional)" name="description" maxLength={500} /></div><Submit variant="secondary">Add project</Submit></ActionForm>}
        </Panel>
      </div>
    </>
  );
}
