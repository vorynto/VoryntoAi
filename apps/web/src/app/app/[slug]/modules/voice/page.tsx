import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, Empty, Notice, PageHeader, Panel, ReleaseBadge, SelectField, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { hourName, LANGUAGES, OUTCOMES, talkTime } from "@/lib/voice";
import { activeBrands } from "../../tasks/data";
import { aiStatus } from "../poster_design/brief";
import Locked from "../[key]/page";
import { blockNumber, startCall, stopAll, unblockNumber } from "./actions";
export const metadata = { title: "AI Voice Calling" };
const PAGE = 20;
export default async function Calls({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const f = w.feature("module.voice");
  if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: "voice" })} />;
  const badge = <ReleaseBadge status={f.release_status} />, hidden = <input type="hidden" name="slug" value={slug} />;
  if (!w.can("calls.view")) return <><PageHeader title="AI Voice Calling" action={badge} /><Notice>Your role can’t open calls. An administrator can change that.</Notice></>;
  const page = Math.min(500, Math.max(1, Number((await searchParams).page) || 1)), base = `/app/${slug}/modules/voice`, manage = w.can("calls.manage"), t = w.tenant.id;
  const [assistants, calls, stop, blocks, brands, ai, leads] = await Promise.all([
    w.db.from("voice_assistants").select("id, brand_id, status, language, questions, from_hour, to_hour, brands(name)").eq("tenant_id", t).order("created_at"),
    w.db.from("voice_calls").select("id, direction, status, outcome, seconds, to_follow_up, created_at, brands(name)", { count: "exact" }).eq("tenant_id", t).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1),
    w.db.from("voice_stops").select("created_at").eq("tenant_id", t).maybeSingle(), w.db.from("voice_blocks").select("id, phone, note", { count: "exact" }).eq("tenant_id", t).order("created_at", { ascending: false }).limit(200), activeBrands(w), aiStatus(w),
    w.db.from("leads").select("id, name, brand_id").eq("tenant_id", t).order("created_at", { ascending: false }).limit(100)]);
  if (calls.error && calls.error.code !== "PGRST103") throw new Error(calls.error.message); const bad = assistants.error ?? stop.error ?? blocks.error; if (bad) throw new Error(bad.message);
  const fresh = brands.filter((b) => !assistants.data!.some((a) => a.brand_id === b.id)), count = calls.count ?? 0;
  return (
    <><PageHeader title="AI Voice Calling" description="Write what your phone assistant says and asks, then practise calls with it." action={badge} />
      <div className="mb-5"><Notice title="These are practice calls">No phone company is connected, so no phone rings and nobody is called. <Link href="/help-center/practise-phone-calls" className="font-semibold underline">How it works</Link></Notice></div>
      {stop.data && <div className="mb-5"><Notice tone="danger" title="All calls are stopped">No lead may be called until someone allows calls again. Practice calls still work.</Notice></div>}
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          {assistants.data!.map((a) => { const own = (leads.data ?? []).filter((l) => l.brand_id === a.brand_id); return (
            <Panel key={a.id} title={a.brands?.name ?? "Assistant"} description={`${LANGUAGES[a.language]}, ${a.questions.length === 1 ? "1 question" : `${a.questions.length} questions`}, calls from ${hourName(a.from_hour)} to ${hourName(a.to_hour)}`} action={<div className="flex items-center gap-3">{a.status === "off" && <Badge tone="danger">Off</Badge>}{manage && <ButtonLink size="sm" variant="secondary" href={`${base}/setup?brand=${a.brand_id}`}>Change<span className="sr-only"> {a.brands?.name}</span></ButtonLink>}</div>}>
              {manage ? <div className="grid items-end gap-5 sm:grid-cols-2">
                <ActionForm action={startCall}>{hidden}<input type="hidden" name="assistant" value={a.id} /><input type="hidden" name="direction" value="in" /><p className="mb-3 text-sm text-muted">You play a customer who phones the business.</p><Submit pendingLabel="Starting…">Someone calls you</Submit></ActionForm>
                <ActionForm action={startCall} className="space-y-3">{hidden}<input type="hidden" name="assistant" value={a.id} /><input type="hidden" name="direction" value="out" /><SelectField label="Who it calls" name="lead" id={`lead-${a.id}`} placeholder="A made-up person" options={own.map((l) => ({ value: l.id, label: l.name }))} /><Submit variant="secondary" pendingLabel="Starting…">The assistant calls</Submit></ActionForm></div>
              : <p className="text-sm text-muted">Your role can read calls but not start them.</p>}</Panel>); })}
          {!assistants.data!.length && <Panel><Empty title={brands.length ? "Set up your phone assistant" : "Add a brand first"}>{!brands.length ? <ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink> : manage ? "Start with a greeting and a few questions. You can change them at any time." : "Someone who manages calls needs to do this first."}</Empty></Panel>}
          {manage && fresh.length > 0 && <Panel title={assistants.data!.length ? "Another brand" : "Choose a brand"}><div className="flex flex-wrap gap-2">{fresh.map((b) => <ButtonLink key={b.id} size="sm" variant={assistants.data!.length ? "secondary" : undefined} href={`${base}/setup?brand=${b.id}`}>Set up {b.name}</ButtonLink>)}</div></Panel>}
          {(count > 0 || page > 1) && <Panel title="Practice calls">{calls.data?.length ? <ul className="-my-2 divide-y">{calls.data.map((c) => <li key={c.id}><Link href={`${base}/${c.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span><span className="font-medium">{c.direction === "in" ? "Someone called" : "The assistant called"}</span><span className="block text-sm text-muted">{[c.brands?.name, dateTime(c.created_at), talkTime(c.seconds)].filter(Boolean).join(", ")}</span></span><span className="flex gap-1.5">{c.to_follow_up.length > 0 && <Badge tone="warn">To follow up</Badge>}<Badge tone={c.status === "live" ? "good" : undefined}>{c.status === "live" ? "On the call" : OUTCOMES[c.outcome!]}</Badge></span></Link></li>)}</ul> : <p className="text-sm text-muted">Nothing on this page.</p>}
            {count > PAGE && <div className="mt-5 flex justify-between border-t pt-4 text-sm">{page > 1 ? <Link href={`${base}?page=${page - 1}`} className="text-link underline">Newer</Link> : <span />}{page * PAGE < count && <Link href={`${base}?page=${page + 1}`} className="text-link underline">Older</Link>}</div>}</Panel>}
        </div>
        <div className="space-y-5">
          <Panel title="What it can answer"><p className="text-sm text-muted">{ai.ai_ready ? "It answers from your saved facts and nothing else. Anything it isn’t sure about is noted for your team." : "AI isn’t switched on, so it asks your questions and notes what callers ask for your team."}</p><div className="mt-4"><ButtonLink size="sm" variant="secondary" href={`/app/${slug}/modules/command_center/facts`}>Open facts</ButtonLink></div></Panel>
          {manage && <Panel title="Stop all calls" description="For emergencies. It covers every brand, and will apply to real calls once a phone line is connected."><ActionForm action={stopAll} confirm={stop.data ? undefined : "Stop all calls for every brand?"}>{hidden}<input type="hidden" name="stop" value={stop.data ? "" : "yes"} /><Submit size="sm" variant={stop.data ? "secondary" : "danger"}>{stop.data ? "Allow calls again" : "Stop all calls"}</Submit></ActionForm></Panel>}
          <Panel title="Do-not-call list" description="These numbers are never called, whatever a lead’s record says.">
            {blocks.data!.length > 0 && <ul className="mb-5 max-h-72 divide-y overflow-y-auto border-b">{blocks.data!.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0 break-words"><span className="font-medium">{b.phone}</span>{b.note && <span className="block text-muted">{b.note}</span>}</span>{manage && <ActionForm action={unblockNumber} confirm={`Allow calls to ${b.phone} again?`}>{hidden}<input type="hidden" name="block" value={b.id} /><Submit size="sm" variant="ghost">Remove<span className="sr-only"> {b.phone}</span></Submit></ActionForm>}</li>)}</ul>}{(blocks.count ?? 0) > 200 && <p className="mb-4 text-sm text-muted">Showing the newest 200 of {blocks.count}.</p>}
            {manage ? <ActionForm action={blockNumber} resetOnOk className="space-y-3">{hidden}<TextField label="Phone number" name="phone" type="tel" required maxLength={30} /><TextField label="Why (optional)" name="note" maxLength={200} /><Submit size="sm" variant="secondary">Add number</Submit></ActionForm> : !blocks.data!.length && <p className="text-sm text-muted">Empty.</p>}</Panel>
        </div>
      </div></>
  );
}
