import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Notice, PageHeader, Panel } from "@/components/ui";
import { type Config, type Draft, type Outcome, skipped, STEPS, type StepType } from "@/lib/automations";
import { errorMessage } from "@/lib/errors";
import { dateTime } from "@/lib/format";
import { UUID } from "@/lib/studio";
import { getTeam } from "../../../tasks/data";
import { remove, restore, turnOff } from "../actions";
import { automator, choices } from "../data";
import { Editor } from "../editor";
export const metadata = { title: "Automation" };
const RUN = { done: ["Finished", "good"], running: ["Running", "neutral"], waiting: ["Waiting", "neutral"], stopped: ["Stopped", "neutral"], failed: ["Didn’t finish", "danger"] } as const;
export default async function AutomationPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ restored?: string }> }) {
  const { slug, id } = await params; const w = await automator(slug); if (!UUID.test(id)) notFound(); const { data: a } = await w.db.from("automations").select("*").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!a) notFound();
  const [c, team, runs, versions] = await Promise.all([choices(w), getTeam(w), w.db.from("automation_runs").select("id, status, log, started_at, resume_at, leads(id, name)").eq("automation_id", id).order("started_at", { ascending: false }).limit(30), w.db.from("automation_versions").select("id, number, created_at, created_by, brand_id, trigger, config, steps").eq("automation_id", id).order("number", { ascending: false }).limit(20)]);
  if (runs.error ?? versions.error) throw new Error((runs.error ?? versions.error)!.message);
  const live = versions.data!.find((v) => v.id === a.live_version_id); const same = (v: { brand_id: string | null; trigger: string; config: unknown; steps: unknown }) => JSON.stringify([v.brand_id, v.trigger, v.config, v.steps]) === JSON.stringify([a.brand_id, a.trigger, a.config, a.steps]); const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={id} /></>;
  const line = (o: Outcome) => o.type === "off" ? "Turned off while waiting" : o.type === "start" ? errorMessage({ message: o.why }) : `${STEPS[o.type as StepType]}${o.path ? `: ${o.path === "yes" ? "the first one" : "otherwise"}` : ""}${o.result === "skip" ? `: skipped. ${skipped(o.why)}` : o.result === "stop" ? ": no, so it stopped" : o.result === "failed" ? `: failed. ${errorMessage({ message: o.why })}` : ""}`;
  return (
    <><Link href={`/app/${slug}/modules/automation`} className="text-sm font-semibold text-link">Automations</Link>
      <div className="mt-2"><PageHeader title={a.name} description={a.is_on && a.turned_on_by ? `Acts for ${team.name(a.turned_on_by)}, who turned it on.` : undefined} action={<div className="flex flex-wrap items-center gap-3"><Badge tone={a.is_on ? "good" : "neutral"}>{a.is_on ? "On" : "Off"}</Badge>{a.is_on && <ActionForm action={turnOff} confirm="Turn this off? Runs that are waiting will stop too.">{hidden}<Submit size="sm" variant="secondary">Turn off</Submit></ActionForm>}</div>} /></div>
      <div className="grid gap-5">
        {a.is_on && live && !same(live) && <Notice tone="warn" title="Your saved changes aren’t live">The earlier steps are still running. Choose “Save and make live” to switch over.</Notice>}
        <Editor key={(await searchParams).restored ?? "draft"} slug={slug} at={{ id, version: a.version }} draft={{ name: a.name, brand: a.brand_id, trigger: a.trigger, config: a.config as Config, steps: a.steps as Draft["steps"] }} isOn={a.is_on} crm={Boolean(w.feature("module.crm")?.has_access)} choices={c} />
        <Panel title="What it has done" description="The last 30 runs. Records are kept for 90 days.">{runs.data!.length === 0 ? <p className="text-sm text-muted">It hasn’t run yet.</p> : <ul className="-my-2 divide-y text-sm">{runs.data!.map((r) => { const [name, tone] = RUN[r.status as keyof typeof RUN]; return <li key={r.id} className="py-3"><details><summary className="cursor-pointer"><span className="ml-1 font-medium">{r.leads?.name ?? "Timed run"}</span><span className="mx-2 text-muted">{dateTime(r.started_at)}</span><Badge tone={tone}>{name}</Badge></summary><ol className="mt-3 list-decimal space-y-1 pl-9 text-muted">{(r.log as Outcome[]).map((o, i) => <li key={i}>{line(o)}</li>)}</ol>{r.resume_at && r.status === "waiting" && <p className="mt-2 pl-4 text-muted">Carries on at {dateTime(r.resume_at)}.</p>}{r.leads && <Link href={`/app/${slug}/modules/crm/${r.leads.id}`} className="mt-2 inline-block pl-4 font-semibold text-link">Open the lead</Link>}</details></li>; })}</ul>}</Panel>
        {versions.data!.length > 0 && <Panel title="Earlier versions" description="Every set of steps that was live. Bringing one back changes your draft, not what is running."><ul className="-my-2 divide-y text-sm">{versions.data!.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="font-medium">Version {v.number}</span><span className="block text-muted">{dateTime(v.created_at)}{v.created_by && `, ${team.name(v.created_by)}`}</span></span>{v.id === a.live_version_id && a.is_on ? <Badge tone="good">Live</Badge> : null}{!same(v) && <ActionForm action={restore} confirm="Replace your draft with this version?">{hidden}<input type="hidden" name="from" value={v.id} /><Submit size="sm" variant="secondary" aria-label={`Bring back version ${v.number}`}>Bring back</Submit></ActionForm>}</li>)}</ul></Panel>}
        <ActionForm action={remove} confirm="Delete this automation, its versions and its records for good?">{hidden}<Submit size="sm" variant="danger">Delete this automation</Submit></ActionForm>
      </div></>
  );
}
