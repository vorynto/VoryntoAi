import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, buttonClass, Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { date } from "@/lib/format";
import { RIGHTS, rightsNote, size } from "@/lib/media";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { deleteFile, saveAsset } from "../actions";
import { canChange, canSee, getFolders, usesOf } from "../data";
export const metadata = { title: "File" };
export default async function FilePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id) || !canSee(w)) notFound();
  const { data: f, error } = await w.db.from("brand_assets").select("*, brands(name), profiles(full_name)").eq("id", id).eq("tenant_id", w.tenant.id).eq("status", "ready").maybeSingle(); if (error) throw new Error(error.message); if (!f) notFound();
  const picture = f.kind === "photo" || f.kind === "logo"; const [folders, uses] = await Promise.all([getFolders(w), f.kind === "document" ? [] : usesOf(w, id)]); const edit = canChange(w), src = `/api/assets/${id}`, r = rightsNote(f.rights, f.rights_until, indiaDay(new Date())); const own = folders.filter((x) => x.brand_id === f.brand_id); const fields = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="asset" value={id} /></>;
  const answers = w.can("brands.edit") && ["command_center", "whatsapp", "voice"].some((k) => w.feature(`module.${k}`)?.has_access);
  return (
    <><Link href={`/app/${slug}/media`} className="text-sm font-semibold text-link">Media library</Link>
      <div className="mt-2"><PageHeader title={f.name} description={<>{f.brands?.name}, {size(f.bytes)}{f.width && `, ${f.width} × ${f.height} pixels`}. Added {date(f.created_at)}{f.profiles?.full_name && ` by ${f.profiles.full_name}`}. {r && <Badge tone={r.late ? "danger" : "neutral"}>{r.text}</Badge>}</>} action={<a href={`${src}?download=1`} className={buttonClass({ variant: "secondary" })}>Download</a>} /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5"><div className={`grid place-items-center overflow-hidden rounded-xl border p-4 ${f.kind === "logo" ? "bg-white" : "bg-sunken"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
          {picture ? <img src={src} alt={f.about || f.name} className="max-h-[60dvh] max-w-full object-contain" /> : f.kind === "video" ? <video src={src} controls preload="metadata" aria-label={f.name} className="max-h-[60dvh] max-w-full" /> : f.kind === "audio" ? <audio src={src} controls preload="metadata" aria-label={f.name} className="w-full" /> : <a href={src} target="_blank" rel="noopener noreferrer" className={buttonClass()}>Open the document</a>}</div>
          {f.kind === "document" && answers && <Panel title="Use it for answers"><p className="text-sm">Choose parts of this document that the assistants may answer from.</p><Link href={`/app/${slug}/modules/command_center/facts/documents/${id}`} className="mt-3 inline-block text-sm font-semibold text-link">Choose parts</Link></Panel>}
          {f.kind !== "document" && <Panel title="Where it’s used">{uses.length ? <ul className="space-y-2 text-sm">{uses.map((u) => <li key={u.href}><Link href={u.href} className="font-semibold text-link">{u.name}</Link> <span className="text-muted">{u.what}</span></li>)}</ul> : <p className="text-sm text-muted">Not in any poster, video, post or landing page you can see.</p>}</Panel>}</div>
        <div className="space-y-5"><Panel title="Details"><ActionForm action={saveAsset} className="space-y-4">{fields}<fieldset disabled={!edit} className="space-y-4">
          <TextField label="Name" name="name" required maxLength={160} defaultValue={f.name} /><Field label="Description" htmlFor="about"><textarea id="about" name="about" rows={3} maxLength={1000} defaultValue={f.about} className="field" /></Field>
          <TextField label="Tags" name="tags" hint="Separate them with commas." maxLength={700} defaultValue={f.tags.join(", ")} />{own.length > 0 && <SelectField label="Folder" name="folder" placeholder="No folder" options={own.map((x) => ({ value: x.id, label: x.name }))} defaultValue={f.folder_id ?? ""} />}
          <SelectField label="Right to use" name="rights" placeholder="Not noted" options={Object.entries(RIGHTS).map(([value, label]) => ({ value, label }))} defaultValue={f.rights === "unknown" ? "" : f.rights} /><TextField label="About the rights (optional)" name="rights_note" hint="For example the photographer, or a licence number." maxLength={300} defaultValue={f.rights_note} /><TextField label="Right to use ends (optional)" name="rights_until" type="date" defaultValue={f.rights_until ?? ""} />
          {edit && <Submit>Save</Submit>}</fieldset></ActionForm>{f.tags.length > 0 && <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">{f.tags.map((t) => <Link key={t} href={`/app/${slug}/media?tag=${encodeURIComponent(t)}`} className="font-semibold text-link">#{t}</Link>)}</p>}</Panel>
          {edit && <ActionForm action={deleteFile} confirm="Delete this file for everyone?">{fields}<Submit size="sm" variant="danger">Delete file</Submit></ActionForm>}</div>
      </div></>
  );
}
