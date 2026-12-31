import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Field, Notice, PageHeader, Panel, TextField } from "@/components/ui";
import { wordsFor, wordsPage, type Texts } from "@/lib/content/words";
import { requireStaff } from "@/lib/session";
import { saveWords, takeDown } from "../../actions";
import { Done, History, PreviewButton, State, type Query } from "../../parts";
export const metadata = { title: "Words on a page" };
export default async function WordsPage({ params, searchParams }: { searchParams: Query; params: Promise<{ key: string }> }) {
  const page = wordsPage((await params).key), s = await requireStaff("website.edit"); if (!page) notFound();
  const { data: d, error } = await s.db.from("site_docs").select("*").eq("kind", "words").eq("slug", page.key).maybeSingle(); if (error) throw new Error(error.message);
  const versions = d ? await s.db.from("site_doc_versions").select("version, created_at, content, profiles(full_name)").eq("doc_id", d.id).order("version", { ascending: false }).limit(20) : null; if (versions?.error) throw new Error(versions.error.message);
  const t = wordsFor(page.key, versions?.data[0]?.content as Texts | undefined), publish = s.can("website.publish"), hidden = <><input type="hidden" name="doc" value={d?.id ?? ""} /><input type="hidden" name="version" value={d?.version ?? 0} /></>;
  return (<><Link href="/admin/website/words" className="text-sm font-semibold text-link">Words on the built-in pages</Link><div className="mt-2"><PageHeader title={page.name} description={<span className="flex flex-wrap items-center gap-2"><State words d={d ?? undefined} /></span>} action={<PreviewButton path={page.path}>Preview the draft</PreviewButton>} /></div><Done query={searchParams} /><div className="grid gap-5">
    {page.group === "Legal" && <Notice tone="warn" title="Ask a lawyer before you publish this">People agree to this text when they sign up or pay. We keep a record of the version each person agreed to.</Notice>}
    <Panel><ActionForm key={d?.version ?? 0} action={saveWords} className="space-y-5">{hidden}<input type="hidden" name="key" value={page.key} />{page.boxes.map((b) => { const hint = [b.hint, b.original && "Empty this box to bring the original words back."].filter(Boolean).join(" "); return b.type === "line" ? <TextField key={b.key} label={b.label} name={b.key} defaultValue={t[b.key]} maxLength={b.max} hint={hint} /> : <Field key={b.key} label={b.label} htmlFor={b.key} hint={hint}><textarea id={b.key} name={b.key} rows={b.type === "pairs" ? 14 : 4} maxLength={b.max} defaultValue={t[b.key]} aria-describedby={hint ? `${b.key}-hint` : undefined} className="field" /></Field>; })}
      <div className="flex flex-wrap gap-3"><Submit variant="secondary" name="then" value="draft">Save draft</Submit>{publish && <Submit name="then" value="publish">Save and publish</Submit>}</div></ActionForm></Panel>
    {d && <History doc={d} back={`words/${page.key}`} versions={versions!.data} />}{d?.live_version && publish && <ActionForm action={takeDown} confirm="Go back to the original words on the website? Your text is kept.">{hidden}<input type="hidden" name="back" value={`words/${page.key}`} /><Submit size="sm" variant="secondary">Use the original words again</Submit></ActionForm>}</div></>);
}
