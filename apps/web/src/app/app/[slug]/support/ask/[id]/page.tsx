import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/article";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, PageHeader, Panel, TextField } from "@/components/ui";
import { getHelp } from "@/lib/help";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { conversation, tooSlow } from "@/lib/support";
import { askHelp, rateHelp } from "../../actions";
export const metadata = { title: "Support assistant" };
export default async function Ask({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const [{ data, error }, help] = await Promise.all([w.db.from("help_questions").select("id, follows, question, status, answer, articles, helpful, ticket_id, created_at").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).limit(200), getHelp().catch(() => [])]); if (error) throw new Error(error.message);
  const items = conversation(data, id); if (!items.length) notFound();
  const last = items.at(-1)!, thinking = last.status === "thinking" && !tooSlow(last.created_at), hidden = <input type="hidden" name="slug" value={slug} />, base = `/app/${slug}/support`;
  const Articles = ({ slugs, title }: { slugs: string[]; title: string }) => { const found = slugs.map((s) => help.find((a) => a.slug === s)).filter((a) => a !== undefined); return found.length > 0 && <div className="mt-3 text-sm"><p className="font-semibold">{title}</p><ul className="mt-1 space-y-1">{found.map((a) => <li key={a.slug}><a href={`/help-center/${a.slug}`} target="_blank" rel="noreferrer" className="text-link underline">{a.title}</a></li>)}</ul></div>; };
  return (
    <>{thinking && <AutoRefresh every={1500} />}<Link href={base} className="text-sm font-semibold text-link">Help and support</Link><div className="mt-2"><PageHeader title="Support assistant" description="It answers from our help articles. It can’t see or change your workspace." /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel><ol aria-label="Your conversation" aria-live="polite" className="space-y-5">{items.map((q) => <li key={q.id} className="space-y-3">
          <div className="ml-auto w-fit max-w-[88%] rounded-xl bg-sunken px-4 py-3"><p className="text-xs font-semibold">You</p><p className="mt-1 text-sm break-words whitespace-pre-line">{q.question}</p></div>
          <div className="w-fit max-w-[88%] min-w-0 rounded-xl bg-tint px-4 py-3"><p className="text-xs font-semibold">Assistant</p><div className="mt-1 text-sm break-words">
            {q.status === "answered" ? <><ArticleBody body={q.answer} /><Articles slugs={q.articles} title="From these articles" /></> : q.status === "thinking" && !tooSlow(q.created_at) ? <p role="status">Reading the help articles…</p>
              : q.articles.length ? <><p>I can’t answer that for certain.</p><Articles slugs={q.articles} title="These articles may help" /></> : <p>I couldn’t find that in our help articles. Our team can help you.</p>}</div>
            {q.status === "answered" && <ActionForm action={rateHelp} className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">{hidden}<input type="hidden" name="question" value={q.id} />{q.helpful === null ? <><span>Did this help?</span><Submit size="sm" variant="secondary" name="helpful" value="yes">Yes</Submit><Submit size="sm" variant="secondary" name="helpful" value="no">No</Submit></> : <span className="text-muted">{q.helpful ? "You said this helped." : "You said this didn’t help. Our team can."}</span>}</ActionForm>}</div>
          {q.ticket_id && <p className="text-sm"><Link href={`${base}/${q.ticket_id}`} className="font-semibold text-link">You asked our team about this</Link></p>}</li>)}</ol>
          {!thinking && <ActionForm key={last.id} action={askHelp} className="mt-6 flex flex-wrap items-end gap-3 border-t pt-5">{hidden}<input type="hidden" name="follows" value={last.id} /><div className="min-w-52 flex-1"><TextField label="Ask something else" name="question" required minLength={3} maxLength={500} autoComplete="off" /></div><Submit pendingLabel="Asking…">Ask</Submit></ActionForm>}</Panel>
        <Panel title="Ask our team" description="For anything about your own account, a payment, or something that isn’t working. Your question comes along."><ButtonLink href={`${base}/new?question=${last.id}`} variant={last.status === "answered" && last.helpful !== false ? "secondary" : undefined}>Ask our team</ButtonLink></Panel>
      </div></>
  );
}
