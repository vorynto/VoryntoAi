import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { CATEGORIES } from "@/lib/content/places";
import { requireStaff } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { deleteGuidance, saveGuidance } from "../../actions";
export const metadata = { title: "Global Knowledge" };
export default async function Note({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { db } = await requireStaff("knowledge.manage"); if (id !== "new" && !UUID.test(id)) notFound();
  const { data: g, error } = id === "new" ? { data: null, error: null } : await db.from("platform_guidance").select("*").eq("id", id).maybeSingle(); if (error) throw new Error(error.message); if (!g && id !== "new") notFound();
  return (<div className="max-w-3xl"><Link href="/admin/knowledge" className="text-sm font-semibold text-link">Global Knowledge</Link><div className="mt-2"><PageHeader title={g?.title ?? "New note"} /></div><div className="grid gap-[18px]">
    <Panel><ActionForm key={g?.version ?? 0} action={saveGuidance} className="space-y-4"><input type="hidden" name="id" value={g?.id ?? ""} /><input type="hidden" name="version" value={g?.version ?? 0} />
      <TextField label="Title" name="title" defaultValue={g?.title} required maxLength={120} /><div className="grid gap-4 sm:grid-cols-2"><SelectField label="For" name="category" placeholder="Every business" options={CATEGORIES} defaultValue={g?.category ?? ""} /><TextField label="Position" name="sort" type="number" min={1} max={999} defaultValue={g?.sort_order ?? 100} hint="Lower numbers come first." /></div>
      <Field label="Advice" hint="Write it as you would tell a new copywriter. Up to 2,000 characters." htmlFor="body"><textarea id="body" name="body" rows={8} maxLength={2000} defaultValue={g?.body} aria-describedby="body-hint" className="field" /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={g?.is_published} className="size-4" />Use this from now on</label><Submit>Save note</Submit></ActionForm></Panel>
    {g && <ActionForm action={deleteGuidance} confirm="Delete this note for good?"><input type="hidden" name="id" value={g.id} /><Submit size="sm" variant="danger">Delete this note</Submit></ActionForm>}</div></div>);
}
