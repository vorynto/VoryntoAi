import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { CATEGORIES } from "@/lib/content/places";
import { KINDS } from "@/lib/playbook";
import { requireStaff } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { deletePlaybook, savePlaybook } from "../../actions";
export const metadata = { title: "Industry Playbooks" };
export default async function Entry({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ for?: string }> }) {
  const { id } = await params, asked = (await searchParams).for, { db } = await requireStaff("knowledge.manage"); if (id !== "new" && !UUID.test(id)) notFound();
  const { data: i, error } = id === "new" ? { data: null, error: null } : await db.from("playbook_items").select("*").eq("id", id).maybeSingle(); if (error) throw new Error(error.message); if (!i && id !== "new") notFound();
  const category = i?.category ?? CATEGORIES.find((c) => c === asked) ?? "";
  return (<div className="max-w-3xl"><Link href={`/admin/playbooks${category && `?for=${encodeURIComponent(category)}`}`} className="text-sm font-semibold text-link">Industry Playbooks</Link><div className="mt-2"><PageHeader title={i?.title ?? "New entry"} /></div><div className="grid gap-[18px]">
    <Panel><ActionForm key={i?.version ?? 0} action={savePlaybook} className="space-y-4"><input type="hidden" name="id" value={i?.id ?? ""} /><input type="hidden" name="version" value={i?.version ?? 0} />
      <div className="grid gap-4 sm:grid-cols-2"><SelectField label="For" name="category" placeholder="Every business" options={CATEGORIES} defaultValue={category} /><SelectField label="Where it appears" name="kind" options={Object.entries(KINDS).map(([value, [label]]) => ({ value, label }))} defaultValue={i?.kind ?? "strategy"} /></div>
      <TextField label="Title" name="title" defaultValue={i?.title} required maxLength={160} /><Field label="Advice" hint="Two or three sentences a shop owner can act on. Up to 1,000 characters." htmlFor="body"><textarea id="body" name="body" rows={5} maxLength={1000} defaultValue={i?.body} aria-describedby="body-hint" className="field" /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Source" name="source" defaultValue={i?.source} maxLength={300} hint="Needed for typical figures." /><TextField label="Date of the source" name="source_date" type="date" defaultValue={i?.source_date ?? undefined} /><TextField label="Position" name="sort" type="number" min={1} max={999} defaultValue={i?.sort_order ?? 100} hint="Lower numbers come first." /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={i?.is_published} className="size-4" />Show it to companies</label><Submit>Save entry</Submit></ActionForm></Panel>
    {i && <ActionForm action={deletePlaybook} confirm="Delete this entry for good?"><input type="hidden" name="id" value={i.id} /><input type="hidden" name="category" value={i.category} /><Submit size="sm" variant="danger">Delete this entry</Submit></ActionForm>}</div></div>);
}
