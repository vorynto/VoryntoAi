import Link from "next/link";
import { notFound } from "next/navigation";
import { LANGUAGES, OBJECTIVES, type Objective } from "@vorynto/poster/model";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Progress } from "@/components/progress";
import { Badge, ButtonLink, Field, Notice, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { clock, dayName, indiaDay, toIndia } from "@/lib/calendar";
import { COMMAND_STATUS } from "@/lib/command";
import { errorMessage } from "@/lib/errors";
import { number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { postState } from "@/lib/social";
import { UUID } from "@/lib/studio";
import { aiStatus } from "../../../poster_design/brief";
import { getChannels } from "../../data";
import { approvePlan, cancelPlan, savePlanPost, skipPlanPost } from "../actions";
export const metadata = { title: "Month plan" };
export default async function MonthPlan({ params }: { params: Promise<{ slug: string; plan: string }> }) {
  const { slug, plan } = await params; const w = await getWorkspace(slug); if (!UUID.test(plan) || !w.feature("module.social")?.has_access) notFound();
  const { data: p, error } = await w.db.from("post_plans").select("*, brands(name)").eq("id", plan).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!p) notFound();
  const [{ data: rows, error: bad }, channels, ai] = await Promise.all([w.db.from("post_plan_items").select("id, at, title, message, objective, offer, status, post_id, error").eq("plan_id", p.id).order("at").order("position"), getChannels(w), aiStatus(w)]); if (bad) throw new Error(bad.message);
  const items = rows!; const { data: posts } = await w.db.from("social_posts").select("id, status, scheduled_at, title").in("id", items.flatMap((i) => (i.post_id ? [i.post_id] : []))); const made = new Map((posts ?? []).map((x) => [x.id, x]));
  const base = `/app/${slug}/modules/social`, edit = w.can("social.edit"), open = edit && p.status === "ready"; const [label, tone] = COMMAND_STATUS[p.status]!;
  const waiting = items.filter((i) => i.status === "proposed"), ready = waiting.filter((i) => i.message), blank = waiting.length - ready.length; const d = p.details as Record<string, string>; const printed = [d.phone, d.website, d.hashtags].filter(Boolean).join(", ");
  const own = (extra: Record<string, string>) => Object.entries({ slug, version: String(p.version), ...extra }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
  const left = (key: string) => { const f = w.feature(key); return !f?.has_access ? "Not in your plan" : f.is_unlimited ? "Unlimited" : `${number(f.remaining ?? 0)} left`; }; const aiWrites = ai.ai_ready && w.feature("ai_credits")?.can_consume;
  return (
    <><p className="mb-3 text-sm"><Link href={base} className="text-link underline">Social media</Link></p>
      <PageHeader title={p.status === "ready" ? "Check the plan" : "Month plan"} description={`${p.brands?.name}, ${dayName(p.from_day)} to ${dayName(p.to_day)}`} action={<Badge tone={tone}>{label}</Badge>} />
      <blockquote className="mb-5 rounded-xl bg-tint p-5 break-words whitespace-pre-line"><p className="sr-only">What the posts are about</p>{p.about}</blockquote>
      {p.status === "planning" ? <Progress url={`/api/post-plans/${p.id}`} title="Planning your posts" workerOnline={ai.worker_online} offline="The planning service isn’t running at the moment. Your request is saved and will start when it’s back. If it can’t start within 12 hours, it’s stopped and not counted." cancel={edit ? { action: cancelPlan, fields: { slug, plan: p.id } } : undefined} />
        : <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
          <div className="space-y-4">
            {p.status === "failed" ? <Notice tone="danger" title="The plan couldn’t be made">No credit was used. <Link href={`${base}/plan`} className="font-semibold underline">Start again</Link></Notice>
              : <ol className="space-y-3" aria-label="Posts">{items.map((i) => { const post = i.post_id ? made.get(i.post_id) : undefined, state = post && postState(post), skipped = i.status === "skipped", on = dayName(indiaDay(i.at)), at = (n: string) => `${n}-${i.id}`, active = open && i.status === "proposed"; return (
                <li key={`${i.id}-${p.version}`} className="rounded-xl border bg-surface p-5"><div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><p className="text-sm text-muted">{on}, {clock(i.at)}</p><h2 className={skipped ? "text-base break-words text-muted line-through" : "text-base break-words"}>{i.title || (i.message ? i.message.slice(0, 80) : "Nothing planned yet")}</h2></div>
                  {state ? <Link href={`${base}/${post!.id}`} className="flex items-center gap-3 text-sm font-semibold text-link"><Badge tone={state.tone}>{state.label}</Badge><span className="underline">Open<span className="sr-only"> the post for {on}</span></span></Link> : i.status === "done" ? <span className="text-sm text-muted">Made. It was deleted later.</span> : skipped ? <Badge>Skipped</Badge> : !i.message ? <Badge tone="warn">Needs an idea</Badge> : null}</div>
                  {!skipped && i.message && <p className="mt-2 text-sm break-words whitespace-pre-line">{i.message}</p>}
                  {!skipped && (i.offer || i.message) && <p className="mt-2 text-sm text-muted">{OBJECTIVES[i.objective as Objective]}{i.offer && <>. Prints “{i.offer}”</>}</p>}
                  {active && i.error && <div className="mt-3"><Notice tone="warn">{errorMessage({ message: i.error })}</Notice></div>}
                  {active && <div className="mt-3 flex flex-wrap items-start gap-x-2"><details className="min-w-0 grow"><summary className="py-1.5 text-sm font-semibold text-link">{i.message ? "Change" : "Write an idea"}<span className="sr-only"> for {on}</span></summary>
                    <ActionForm action={savePlanPost} className="mt-3 space-y-4 rounded-lg bg-sunken p-4">{own({ item: i.id })}
                      <Field label="What it’s about" htmlFor={at("message")}><textarea id={at("message")} name="message" rows={3} required minLength={5} maxLength={1000} defaultValue={i.message} className="field" /></Field>
                      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Name (only your team sees it)" name="title" id={at("title")} maxLength={160} defaultValue={i.title} /><SelectField label="Purpose" name="objective" id={at("objective")} defaultValue={i.objective} options={Object.entries(OBJECTIVES).map(([value, l]) => ({ value, label: l }))} />
                        <TextField label="Offer or price, printed as typed" name="offer" id={at("offer")} maxLength={80} defaultValue={i.offer} /><TextField label="When to post it" name="at" id={at("at")} type="datetime-local" required defaultValue={toIndia(i.at)} /></div>
                      <Submit size="sm">Save</Submit></ActionForm></details>
                    <ActionForm action={skipPlanPost}>{own({ item: i.id, skip: "yes" })}<Submit size="sm" variant="ghost">Skip<span className="sr-only"> {on}</span></Submit></ActionForm></div>}
                  {open && skipped && <ActionForm action={skipPlanPost} className="mt-2">{own({ item: i.id, skip: "no" })}<Submit size="sm" variant="ghost">Put it back<span className="sr-only"> on {on}</span></Submit></ActionForm>}
                </li>); })}</ol>}
          </div>
          <div className="space-y-5 lg:sticky lg:top-24">
            {open && waiting.length > 0 && <Panel title="Your decision"><p className="text-sm text-muted">{ready.length ? `${ready.length === 1 ? "One post is" : `${ready.length} posts are`} ready to make. Each becomes a draft on your calendar and still needs your usual approval.` : "Write an idea for at least one day first."}{blank > 0 && ready.length > 0 && ` ${blank === 1 ? "One day has" : `${blank} days have`} no idea yet and will wait here.`}</p>
              {ready.length > 0 && <div className="mt-4 border-t pt-4 text-sm"><p className="font-medium">What it uses</p><dl className="mt-1.5 space-y-1.5"><div className="flex justify-between gap-4"><dt className="text-muted">{ready.length} scheduled {ready.length === 1 ? "post" : "posts"}</dt><dd className="shrink-0 tabular-nums">{left("scheduled_posts")}</dd></div>{aiWrites && <div className="flex justify-between gap-4"><dt className="text-muted">Up to {ready.length} AI {ready.length === 1 ? "credit" : "credits"}</dt><dd className="shrink-0 tabular-nums">{left("ai_credits")}</dd></div>}</dl>{!aiWrites && <p className="mt-2 text-muted">AI isn’t available now, so each caption starts from the words in this plan.</p>}</div>}
              <ActionForm action={approvePlan} className="mt-4">{own({ plan: p.id })}<Submit className="w-full" disabled={!ready.length}>{ready.length > 1 ? `Make the ${ready.length} posts` : "Make the post"}</Submit></ActionForm>
              <ActionForm action={cancelPlan} className="mt-2">{own({ plan: p.id })}<Submit variant="ghost" size="sm" className="w-full">{items.some((i) => i.status === "done") ? "Drop the rest" : "Cancel the plan"}</Submit></ActionForm></Panel>}
            {p.status === "done" && <Panel title="On your calendar"><p className="text-sm text-muted">Instagram posts need a picture. Open each post to check the words, add one and send it for approval.</p><div className="mt-4"><ButtonLink size="sm" href={`${base}?month=${p.from_day.slice(0, 7)}`}>Open the calendar</ButtonLink></div></Panel>}
            <Panel title="For every post"><dl className="space-y-2 text-sm"><div><dt className="text-muted">Channels</dt><dd>{channels.filter((c) => p.channels.includes(c.key)).map((c) => c.name).join(", ")}</dd></div><div><dt className="text-muted">Language</dt><dd>{LANGUAGES[p.language as keyof typeof LANGUAGES]}</dd></div>{printed && <div><dt className="text-muted">Printed as typed</dt><dd className="break-words">{printed}</dd></div>}</dl></Panel>
            {["ready", "done"].includes(p.status) && <p className="px-1 text-sm text-muted">{p.made_with === "rules" ? "Planned without AI, from your own words. No AI credit was used." : "Planned by AI. It can make mistakes, so check each idea."}</p>}
          </div></div>}
      {(posts ?? []).some((x) => x.status === "generating") && <AutoRefresh />}</>
  );
}
