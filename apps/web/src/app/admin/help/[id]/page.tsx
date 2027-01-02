import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/article";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { requireStaff } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { SECTIONS } from "@/lib/support";
import { choices } from "@/lib/tasks";
import { deleteArticle, saveArticle } from "../../support/actions";
export const metadata = { title: "Help article" };
export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { db } = await requireStaff("help.manage"); if (id !== "new" && !UUID.test(id)) notFound();
  const { data: a } = id === "new" ? { data: null } : await db.from("help_articles").select("*").eq("id", id).maybeSingle(); if (!a && id !== "new") notFound(); const hidden = <><input type="hidden" name="article" value={a?.id ?? ""} /><input type="hidden" name="version" value={a?.version ?? 0} /></>;
  return (<><Link href="/admin/help" className="text-sm font-semibold text-link">Help articles</Link><div className="mt-2"><PageHeader title={a?.title ?? "New article"} action={a?.is_published && <ButtonLink href={`/help-center/${a.slug}`} variant="secondary">See it on the website</ButtonLink>} /></div>
    <div className="grid gap-5"><Panel><ActionForm key={a?.version ?? 0} action={saveArticle} className="space-y-4">{hidden}<TextField label="Title" name="title" defaultValue={a?.title} required maxLength={160} /><TextField label="One line about it" name="summary" defaultValue={a?.summary} maxLength={300} />
      <Field label="Text" htmlFor="body" hint="Leave an empty line between paragraphs. Start a line with ## for a heading, - for a list, or 1. for steps."><textarea id="body" name="body" rows={18} maxLength={20000} defaultValue={a?.body} aria-describedby="body-hint" className="field" /></Field>
      <div className="grid gap-4 sm:grid-cols-3"><SelectField label="Section" name="section" options={choices(SECTIONS)} defaultValue={a?.section ?? "guides"} /><TextField label="Web address" name="slug" defaultValue={a?.slug} maxLength={80} hint="Leave blank to use the title." /><TextField label="Position" name="sort" type="number" min={1} max={999} defaultValue={a?.sort_order ?? 100} hint="Lower numbers come first." /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={a?.is_published} /> Published</label><Submit>Save article</Submit></ActionForm></Panel>
      {a?.body && <Panel title="How it looks"><div className="max-w-prose"><ArticleBody body={a.body} /></div></Panel>}
      {a && <ActionForm action={deleteArticle} confirm="Delete this article for good?">{hidden}<Submit size="sm" variant="danger">Delete this article</Submit></ActionForm>}</div></>);
}
