import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Empty, Metric, PageHeader, Panel, Table, type Tone } from "@/components/ui";
import { env } from "@/lib/env";
import { dateTime, number } from "@/lib/format";
import { requireStaff } from "@/lib/session";
export const metadata = { title: "System Health" };
type Health = { now: string; database_bytes: number; workers: { name: string; last_seen_at: string; alive: boolean }[]; jobs: { waiting: number; running: number; failed: number; done: number; oldest: string | null }; email: { waiting: number; failed: number }; setup: { open: number }; payments: { failed: number; last: string | null }; webhooks: { waiting: number; failed: number }; failures: { kind: string; error: string; n: number; last: string }[] };
const KIND: Record<string, string> = { "poster.generate": "Posters", "post.write": "Captions", "post.plan": "Month plans", "site.check": "Website checks", "command.plan": "Command Center plans", "whatsapp.reply": "WhatsApp replies", "ads.write": "Ads", "email.write": "Emails", "video.write": "Video scripts", "video.render": "Videos", "call.turn": "Calls", "help.answer": "Help answers", "document.read": "Documents" };
const WHY: Record<string, string> = { worker_lost: "The background service stopped while working", timed_out: "Nothing picked it up in time", subscription_inactive: "The company’s plan had ended", no_text: "The file had no text to read" };
export default async function System() {
  const s = await requireStaff("system.view"), { data, error } = await s.db.rpc("admin_system"); if (error) throw new Error(error.message); const h = data as unknown as Health, e = env(), alive = h.workers.filter((w) => w.alive), waited = h.jobs.oldest ? Math.round((Date.parse(h.now) - Date.parse(h.jobs.oldest)) / 60_000) : 0;
  const mail = Boolean(e.SMTP_URL), real = e.PAYMENT_PROVIDER !== "sandbox"; type Part = [name: string, tone: Tone, state: string, text: ReactNode, href?: string];
  const parts: Part[] = [
    ["Website", "good", "Running", "You are looking at it."], ["Database", "good", "Running", `${number(Math.round(h.database_bytes / 1_048_576))} MB in use.`],
    ["Background service", alive.length ? "good" : "danger", alive.length ? "Running" : "Not running", alive.length ? `${alive.length} running.` : h.workers[0] ? `Last seen ${dateTime(h.workers[0].last_seen_at)}. Posters, videos and checks wait until it starts.` : "It has never started. Posters, videos and checks wait until it does."],
    ["Work queue", waited > 10 ? "warn" : "good", waited > 10 ? "Slow" : "Moving", h.jobs.waiting ? `${number(h.jobs.waiting)} waiting, the oldest for ${number(waited)} minutes.` : "Nothing is waiting."],
    ["Email", !mail || h.email.failed ? "warn" : "good", !mail ? "Not connected" : h.email.failed ? "Needs a look" : "Working", `${number(h.email.waiting)} waiting, ${number(h.email.failed)} not sent.`, "/admin/operations"],
    ["Payments", h.payments.failed ? "warn" : real ? "good" : "neutral", h.payments.failed ? "Needs a look" : real ? "Connected" : "Practice mode", h.payments.failed ? `${number(h.payments.failed)} payment notices could not be used.` : h.payments.last ? `Last payment notice ${dateTime(h.payments.last)}.` : "No payment notice yet.", "/admin/operations"],
    ["Company setup", h.setup.open ? "warn" : "good", h.setup.open ? "Needs a look" : "Working", h.setup.open ? `${number(h.setup.open)} paid orders are not set up yet.` : "Every paid order is set up.", "/admin/operations"],
    ["Customers’ own systems", h.webhooks.failed ? "warn" : "good", h.webhooks.failed ? "Some refused" : "Working", `${number(h.webhooks.waiting)} leads waiting to be passed on, ${number(h.webhooks.failed)} refused in 24 hours.`],
  ];
  return (<><PageHeader title="System Health" description={`Checked ${dateTime(h.now)}. Reload the page to check again.`} /><div className="grid gap-[18px]">
    <dl className="grid grid-cols-2 gap-[18px] xl:grid-cols-4"><Metric label="Waiting" value={number(h.jobs.waiting)} note="Work not started" /><Metric label="In progress" value={number(h.jobs.running)} note="Right now" /><Metric label="Finished" value={number(h.jobs.done)} note="Last 24 hours" /><Metric label="Failed" value={number(h.jobs.failed)} note="Last 24 hours" /></dl>
    <Panel title="Parts"><ul className="grid gap-2.5">{parts.map(([name, tone, state, text, href]) => <li key={name} className="item"><span className="min-w-0 flex-1"><span className="block font-semibold">{href && s.can("provisioning.manage") ? <Link href={href} className="hover:text-link">{name}</Link> : name}</span><span className="block text-sm text-muted">{text}</span></span><Badge tone={tone}>{state}</Badge></li>)}</ul></Panel>
    <Panel title="What failed this week">{h.failures.length ? <Table head={["Work", "Why", "Times", "Last"]}>{h.failures.map((f) => <tr key={f.kind + f.error}><td className="font-medium">{KIND[f.kind] ?? f.kind}</td><td>{WHY[f.error] ?? (f.error || "No reason was given")}</td><td>{number(f.n)}</td><td className="whitespace-nowrap">{dateTime(f.last)}</td></tr>)}</Table> : <Empty title="Nothing failed">Work that fails is listed here with the reason.</Empty>}</Panel></div></>);
}
