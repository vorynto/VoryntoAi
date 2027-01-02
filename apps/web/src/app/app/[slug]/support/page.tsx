import Link from "next/link";
import { Badge, ButtonLink, Empty, PageHeader, Panel, TextField } from "@/components/ui";
import { ActionForm, Submit } from "@/components/form";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { STATUS } from "@/lib/support";
import { getTeam } from "../tasks/data";
import { askHelp } from "./actions";
export const metadata = { title: "Help and support" };
export default async function Support({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const base = `/app/${w.tenant.slug}/support`;
  const [{ data, error }, asked, team] = await Promise.all([w.db.from("support_tickets").select("id, number, subject, status, created_by, last_message_at").eq("tenant_id", w.tenant.id).order("last_message_at", { ascending: false }).limit(100), w.db.from("help_questions").select("id, question").eq("tenant_id", w.tenant.id).is("follows", null).order("created_at", { ascending: false }).limit(5), getTeam(w)]); if (error) throw new Error(error.message);
  // Tickets matter most when something is wrong, so a problem here never hides them.
  if (asked.error) console.error(asked.error.message); const recent = asked.data ?? [];
  const priority = w.feature("priority_support")?.has_access;
  return (
    <><PageHeader title="Help and support" description={priority ? "Your plan includes priority support, so your tickets go to the front of the queue." : "Find an answer, or ask our team."} action={<ButtonLink href={`${base}/new`}>Ask for help</ButtonLink>} />
      <div className="grid gap-5">
        {asked.error ? <Panel title="Find an answer"><ButtonLink href="/help-center" variant="secondary">Open the help centre</ButtonLink></Panel> : <Panel title="Ask the support assistant" description="It answers from our help articles, and doesn’t use your AI credits. We read questions it couldn’t answer, without your name, to improve the articles."><ActionForm action={askHelp} className="flex flex-wrap items-end gap-3"><input type="hidden" name="slug" value={w.tenant.slug} /><div className="min-w-52 flex-1"><TextField label="What do you need help with?" name="question" required minLength={3} maxLength={500} autoComplete="off" placeholder="How do I invite a colleague?" /></div><Submit pendingLabel="Asking…">Ask</Submit></ActionForm>
          <p className="mt-4 text-sm"><Link href="/help-center" className="font-semibold text-link">Search or browse the help centre</Link></p>
          {recent.length > 0 && <div className="mt-5 border-t pt-4"><p className="text-sm font-semibold">What you asked lately</p><ul className="mt-2 space-y-1.5 text-sm">{recent.map((q) => <li key={q.id}><Link href={`${base}/ask/${q.id}`} className="text-link break-words underline">{q.question}</Link></li>)}</ul></div>}</Panel>}
        <Panel title={w.can("support.view") ? "Tickets from your company" : "Your tickets"}>{data.length ? <ul className="-my-3 divide-y">{data.map((t) => <li key={t.id}><Link href={`${base}/${t.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{t.subject}</span><span className="block text-sm text-muted">Ticket {t.number}, {t.created_by === w.user.id ? "opened by you" : team.name(t.created_by)}, last message {dateTime(t.last_message_at)}</span></span><Badge tone={STATUS[t.status]!.tone}>{STATUS[t.status]!.customer}</Badge></Link></li>)}</ul>
          : <Empty title="No tickets yet">When you ask our team something, the conversation stays here.</Empty>}</Panel>
      </div></>
  );
}
