import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { CATEGORY, PRIORITY } from "@/lib/support";
import { choices } from "@/lib/tasks";
import { openTicket } from "../actions";
export const metadata = { title: "Ask for help" };
export default async function NewTicket({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ question?: string }> }) {
  const w = await getWorkspace((await params).slug); const slug = w.tenant.slug, { question = "" } = await searchParams;
  const { data: q } = UUID.test(question) ? await w.db.from("help_questions").select("id, question, answer").eq("id", question).eq("tenant_id", w.tenant.id).maybeSingle() : { data: null };
  return (<><Link href={`/app/${slug}/support`} className="text-sm font-semibold text-link">Help and support</Link><div className="mt-2"><PageHeader title="Ask for help" description="We reply on the ticket, and you’ll get a notification." /></div>
    <Panel><ActionForm action={openTicket} className="max-w-2xl space-y-4"><input type="hidden" name="slug" value={slug} />{q && <input type="hidden" name="question" value={q.id} />}
      <TextField label="In a few words" name="subject" defaultValue={q?.question.replace(/\s+/g, " ").slice(0, 160)} required maxLength={160} placeholder="My poster won’t download" />
      <div className="grid gap-4 sm:grid-cols-2"><SelectField label="What is it about?" name="category" options={choices(CATEGORY)} defaultValue="question" /><SelectField label="How urgent is it?" name="priority" options={choices(PRIORITY)} defaultValue="normal" hint="Urgent means you can’t work until it’s fixed." /></div>
      <Field label="What happened?" htmlFor="body" hint="Say what you were doing, and what you expected. Never send passwords or card numbers."><textarea id="body" name="body" rows={7} required maxLength={8000} defaultValue={q ? `I asked the support assistant: ${q.question}\n${q.answer ? `\nIt answered: ${q.answer}\n` : ""}\n` : undefined} aria-describedby="body-hint" className="field" /></Field>
      <Field label="Screenshot or PDF (optional)" htmlFor="file" hint="Up to 4 MB. Larger pictures are made smaller for you."><ImageInput pdf id="file" name="file" aria-describedby="file-hint" /></Field>
      <Submit pendingLabel="Sending…">Send to support</Submit></ActionForm></Panel></>);
}
