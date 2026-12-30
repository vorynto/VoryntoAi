import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Progress } from "@/components/progress";
import { Badge, ButtonLink, Notice, PageHeader, Panel } from "@/components/ui";
import { COMMAND_STATUS, FACT_KINDS, pointer, type FactKind } from "@/lib/command";
import { dateTime, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { activeBrands, getTeam } from "../../../tasks/data";
import { aiStatus } from "../../poster_design/brief";
import { approve, cancel } from "../actions";
import { AskForm } from "../ask-form";
import { getResults, type Step } from "../data";
import { needsWords, StepCard } from "../step";
export const metadata = { title: "Plan" };
export default async function Command({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id) || !w.feature("module.command_center")?.has_access || w.feature("module.command_center")?.release_status === "in_development") notFound();
  const { data: c, error } = await w.db.from("commands").select("*, brands(name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!c) notFound();
  const [{ data: rows }, team, ai, { data: facts }, brands] = await Promise.all([w.db.from("command_steps").select("id, kind, title, details, status, result_id, error").eq("command_id", c.id).order("position"), getTeam(w), aiStatus(w), w.db.from("knowledge_facts").select("id, kind, title, body").in("id", c.fact_ids), activeBrands(w)]);
  const steps = (rows ?? []) as Step[], results = await getResults(w, steps), waiting = steps.filter((s) => s.status === "proposed"); const may = w.can("agents.execute"), open = may && c.status === "ready"; const [label, tone] = COMMAND_STATUS[c.status]!;
  const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="command" value={c.id} /><input type="hidden" name="version" value={c.version} /></>;
  const uses = ([["poster_generations", "posters", waiting.filter((s) => s.kind === "poster").length], ["ai_credits", "AI credits, if AI writes the captions", waiting.filter((s) => s.kind === "post").length], ["scheduled_posts", "scheduled posts", waiting.filter((s) => s.kind === "post" && s.details.at).length]] as const).filter((u) => u[2] > 0);
  const elsewhere = c.elsewhere.map((k) => ({ k, p: pointer(k, w.feature) })).filter((x) => x.p); const busy = [...results.values()].some((r) => r.busy); const again = may && brands.some((b) => b.id === c.brand_id);
  return (
    <><p className="mb-3 text-sm"><Link href={`/app/${slug}/modules/command_center`} className="text-link underline">AI Command Center</Link></p>
      <PageHeader title={c.status === "ready" ? "Check the plan" : "Plan"} description={`${c.brands?.name}, asked by ${team.name(c.created_by)}, ${dateTime(c.created_at)}`} action={<Badge tone={tone}>{label}</Badge>} />
      <blockquote className="mb-5 rounded-xl bg-tint p-5 break-words whitespace-pre-line"><p className="sr-only">The request</p>{c.request}</blockquote>
      {c.status === "planning" ? <Progress url={`/api/commands/${c.id}`} title="Making the plan" workerOnline={ai.worker_online} takes="This usually takes a few seconds." offline="The planning service isn’t running at the moment. Your request is saved and will start when it’s back. If it can’t start within 12 hours, it’s stopped and not counted." cancel={may ? { action: cancel, fields: { slug, command: c.id } } : undefined} />
        : <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
          <div className="space-y-5">
            {c.status === "failed" && <Notice tone="danger" title="The plan couldn’t be made">Nothing was started, and no credit was used. You can ask again.</Notice>}
            {c.reply && <Panel title="Answer"><p className="whitespace-pre-line">{c.reply}</p></Panel>}
            {elsewhere.length > 0 && <Notice title="Not part of this plan"><ul className="space-y-1.5">{elsewhere.map(({ k, p }) => <li key={k}>{p!.text}{p!.module && <> <Link href={`/app/${slug}/modules/${p!.module}`} className="font-semibold underline">{p!.link}</Link></>}</li>)}</ul></Notice>}
            {steps.length > 0 ? <ol className="space-y-3" aria-label="Steps">{steps.map((s, i) => <StepCard key={`${s.id}-${c.version}`} s={s} n={i + 1} slug={slug} version={c.version} open={open} result={s.result_id ? results.get(s.result_id) : undefined} />)}</ol>
              : c.status === "ready" && !c.reply && !elsewhere.length && <Notice title={facts?.length ? "No steps to plan" : "We couldn’t turn that into a plan"}>{facts?.length ? "What you’ve saved about this is shown on this page." : c.made_with === "rules" ? "Without AI, only simple requests in English are understood. Try “Make a poster about our new coffee” or “Remind me to call the printer on Monday”." : "Try saying which posters, posts or tasks you need."}</Notice>}
            {again && (!open || !waiting.length) && <Panel title={c.status === "failed" ? "Try again" : "Ask for something else"}><AskForm slug={slug} brands={brands} brand={c.brand_id} text={["failed", "cancelled"].includes(c.status) || !steps.length ? c.request : undefined} /></Panel>}
          </div>
          <div className="space-y-5">
            {open && waiting.length > 0 && <Panel title="Your decision"><p className="text-sm text-muted">{waiting.length === 1 ? "One step is" : `${waiting.length} steps are`} waiting. Nothing starts until you approve. Posters and posts are made as drafts, and still need your usual approval before anyone can use them.</p>
              {uses.length > 0 && <div className="mt-4 border-t pt-4 text-sm"><p className="font-medium">What it uses</p><dl className="mt-1.5 space-y-1.5">{uses.map(([key, name, n]) => { const f = w.feature(key); return <div key={key} className="flex justify-between gap-4"><dt className="text-muted">{n} {n === 1 ? name.replace(/^(poster|scheduled post)s/, "$1").replace("AI credits", "AI credit") : name}</dt><dd className="shrink-0 tabular-nums">{!f?.has_access ? "Not in your plan" : f.is_unlimited ? "Unlimited" : `${number(f.remaining ?? 0)} left`}</dd></div>; })}</dl></div>}
              <ActionForm action={approve} className="mt-4">{hidden}<Submit className="w-full" disabled={waiting.some(needsWords)}>{waiting.length === 1 ? "Approve and start" : `Approve and start ${waiting.length} steps`}</Submit></ActionForm>
              {waiting.some(needsWords) && <p className="mt-2 text-sm text-muted">Finish or skip the marked step first.</p>}
              <ActionForm action={cancel} className="mt-2">{hidden}<Submit variant="ghost" size="sm" className="w-full">{steps.some((s) => s.status === "done") ? "Drop the rest" : "Cancel the plan"}</Submit></ActionForm></Panel>}
            {Boolean(facts?.length) && <Panel title="Saved facts it looked at"><ul className="space-y-4 text-sm">{facts!.map((f) => <li key={f.id}><p className="font-medium">{f.title}</p><p className="text-xs text-muted">{FACT_KINDS[f.kind as FactKind]}</p><p className="mt-1 whitespace-pre-line text-muted">{f.body}</p></li>)}</ul><div className="mt-4"><ButtonLink size="sm" variant="secondary" href={`/app/${slug}/modules/command_center/facts`}>Open facts</ButtonLink></div></Panel>}
            {["ready", "done"].includes(c.status) && <p className="px-1 text-sm text-muted">{c.made_with === "rules" ? "Planned without AI. No AI credit was used." : "Planned by AI. It can make mistakes, so check each step."}</p>}
          </div></div>}
      {busy && <AutoRefresh />}</>
  );
}
