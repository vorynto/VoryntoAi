import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, cx, Empty, Field, Notice, PageHeader, Panel, ReleaseBadge, SelectField, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { MODES, REASONS, type Mode } from "@/lib/whatsapp";
import { activeBrands, getTeam } from "../../tasks/data";
import { aiStatus } from "../poster_design/brief";
import Locked from "../[key]/page";
import { startPractice, writeAsCustomer } from "./actions";
export const metadata = { title: "AI WhatsApp Chatbot" };
const PAGE = 30, VIEWS = { waiting: "Waiting", mine: "Mine", open: "All open", closed: "Closed" } as const;
export default async function Inbox({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ view?: string; page?: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const f = w.feature("module.whatsapp");
  if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: "whatsapp" })} />;
  const badge = <ReleaseBadge status={f.release_status} />, hidden = <input type="hidden" name="slug" value={slug} />;
  if (!w.can("whatsapp.view")) return <><PageHeader title="AI WhatsApp Chatbot" action={badge} /><Notice>Your role can’t open customer chats. An administrator can change that.</Notice></>;
  const s = await searchParams, view = (s.view && s.view in VIEWS ? s.view : "waiting") as keyof typeof VIEWS, page = Math.min(500, Math.max(1, Number(s.page) || 1)), base = `/app/${slug}/modules/whatsapp`, setup = w.can("integrations.manage");
  let find = w.db.from("whatsapp_chats").select("id, name, phone, status, waiting, needs_person, reason, mode, assigned_to, last_at, last_text, tags, opted_out_at, brands(name), whatsapp_numbers(kind, mode)", { count: "exact" }).eq("tenant_id", w.tenant.id).eq("status", view === "closed" ? "closed" : "open");
  if (view === "waiting") find = find.or("waiting.eq.true,needs_person.eq.true"); if (view === "mine") find = find.eq("assigned_to", w.user.id);
  const [{ data, count, error }, numbers, brands, team, ai] = await Promise.all([find.order("last_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1), w.db.from("whatsapp_numbers").select("id, kind, name, status, mode, brand_id, brands(name)").eq("tenant_id", w.tenant.id).order("created_at"), activeBrands(w), getTeam(w), aiStatus(w)]);
  if (error && error.code !== "PGRST103") throw new Error(error.message); if (numbers.error) throw new Error(numbers.error.message);
  const practice = numbers.data.filter((n) => n.kind === "practice" && n.status === "on"), real = numbers.data.some((n) => n.kind === "cloud"), fresh = brands.filter((b) => !numbers.data.some((n) => n.kind === "practice" && n.brand_id === b.id));
  const start = <ActionForm action={startPractice} className="flex flex-wrap items-end gap-3">{hidden}<div className="min-w-48 flex-1"><SelectField label="Brand" name="brand" options={fresh.map((b) => ({ value: b.id, label: b.name }))} /></div><Submit>Start practising</Submit></ActionForm>;
  const link = (v: string, n = 1) => `${base}?${new URLSearchParams({ view: v, ...(n > 1 ? { page: String(n) } : {}) })}`;
  return (
    <><PageHeader title="AI WhatsApp Chatbot" description="Customer chats in one place. The assistant uses only your saved facts, and your team can step in at any time." action={<div className="flex items-center gap-3">{badge}{numbers.data.length > 0 && <ButtonLink href={`${base}/templates`} variant="secondary" size="sm">Templates</ButtonLink>}{setup && numbers.data.length > 0 && <ButtonLink href={`${base}/settings`} variant="secondary" size="sm">WhatsApp settings</ButtonLink>}</div>} />
      {!real && <div className="mb-5"><Notice title="These are practice chats">No WhatsApp number is connected, so nothing here is sent to anyone. <Link href="/help-center/practise-whatsapp-chats" className="font-semibold underline">How it works</Link></Notice></div>}
      {!numbers.data.length ? <Panel title="Try it with a practice chat" description="You write as the customer, then see what your team and the assistant would do.">{!setup ? <p className="text-sm text-muted">An administrator needs to start this first.</p> : brands.length ? start : <Empty title="Add a brand first"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></Empty>}</Panel> : <>
      <AutoRefresh /><div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel><nav aria-label="Which chats" className="-mt-1 mb-4 flex flex-wrap gap-1.5">{Object.entries(VIEWS).map(([k, label]) => <Link key={k} href={link(k)} aria-current={k === view ? "page" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", k === view ? "bg-tint text-link" : "text-muted hover:text-ink")}>{label}</Link>)}</nav>
          {data?.length ? <ul className="-mb-2 divide-y border-t">{data.map((c) => { const mode = (c.mode ?? c.whatsapp_numbers?.mode) as Mode; return (
            <li key={c.id}><Link href={`${base}/${c.id}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 py-3.5 hover:text-link"><span className="min-w-0 flex-1 basis-52"><span className="font-medium break-words">{c.name || (c.phone ? `+${c.phone}` : "Customer")}</span><span className="block truncate text-sm text-muted">{c.last_text}</span><span className="block text-xs text-muted">{[brands.length > 1 && c.brands?.name, dateTime(c.last_at), c.assigned_to && team.name(c.assigned_to), ...c.tags].filter(Boolean).join(", ")}</span></span>
              <span className="flex flex-wrap justify-end gap-1.5">{real && c.whatsapp_numbers?.kind === "practice" && <Badge>Practice</Badge>}{c.needs_person ? <span title={REASONS[c.reason]}><Badge tone="warn">Needs a person</Badge></span> : c.opted_out_at ? <Badge tone="danger">Said STOP</Badge> : c.waiting ? <Badge tone="warn">{mode === "ai" ? "Assistant is replying" : "Waiting for a reply"}</Badge> : null}</span></Link></li>); })}</ul>
          : <Empty title={page > 1 ? "Nothing on this page" : view === "waiting" ? "Nobody is waiting" : "No chats here"}>{page > 1 ? <Link href={link(view)} className="text-link underline">Go to the newest</Link> : practice.length ? "Write a practice message to see how a chat works." : null}</Empty>}
          {(count ?? 0) > PAGE && <div className="mt-5 flex justify-between border-t pt-4 text-sm">{page > 1 ? <Link href={link(view, page - 1)} className="text-link underline">Newer</Link> : <span />}{page * PAGE < (count ?? 0) && <Link href={link(view, page + 1)} className="text-link underline">Older</Link>}</div>}</Panel>
        <div className="space-y-5">
          {practice.length > 0 && w.can("whatsapp.reply") && <Panel title="New practice chat" description="Write what a customer might ask."><ActionForm action={writeAsCustomer} className="space-y-4">{hidden}{practice.length > 1 ? <SelectField label="Brand" name="number" options={practice.map((n) => ({ value: n.id, label: n.brands?.name ?? n.name }))} /> : <input type="hidden" name="number" value={practice[0]!.id} />}<TextField label="Customer’s name" name="name" maxLength={120} defaultValue="Practice customer" /><Field label="Their message" htmlFor="text"><textarea id="text" name="text" rows={3} required maxLength={4000} placeholder="What are your delivery charges?" className="field" /></Field><Submit>Start chat</Submit></ActionForm></Panel>}
          <Panel title="Who answers"><ul className="space-y-3 text-sm">{numbers.data.map((n) => <li key={n.id}><span className="font-medium">{n.kind === "practice" ? `Practice, ${n.brands?.name}` : n.name}</span><span className="block text-muted">{n.status === "off" ? "Switched off" : MODES[n.mode as Mode][0]}</span></li>)}</ul>
            {!ai.ai_ready && <p className="mt-4 text-sm text-muted">AI isn’t switched on, so the assistant can’t write replies. Your team can, and matching facts are shown beside each chat.</p>}</Panel>
          <Panel title="What the assistant knows"><p className="text-sm text-muted">Prices, hours, policies and answers to common questions. It never answers from anything else.</p><div className="mt-4"><ButtonLink size="sm" variant="secondary" href={`/app/${slug}/modules/command_center/facts`}>Open facts</ButtonLink></div></Panel>
          {setup && fresh.length > 0 && <Panel title="Practise for another brand">{start}</Panel>}
        </div>
      </div></>}</>
  );
}
