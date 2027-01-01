import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LANGUAGES } from "@vorynto/poster/model";
import { WEEKDAYS } from "@vorynto/poster/month";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, Empty, Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { dayName, indiaDay } from "@/lib/calendar";
import { COMMAND_STATUS } from "@/lib/command";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { aiStatus } from "../../poster_design/brief";
import { getChannels } from "../data";
import { requestPlan } from "./actions";
export const metadata = { title: "Plan a month" };
export default async function PlanMonth({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); if (!w.feature("module.social")?.has_access || !w.can("social.edit")) notFound();
  const [{ data: brands }, channels, ai, { data: plans }] = await Promise.all([
    w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"), getChannels(w), aiStatus(w),
    w.db.from("post_plans").select("id, from_day, to_day, status, created_at, brands(name)").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).limit(10),
  ]);
  const day = (n: number) => indiaDay(new Date(new Date().getTime() + n * 86_400_000)); const base = `/app/${slug}/modules/social`; const credits = ai.ai_ready && w.feature("ai_credits")?.can_consume;
  return (
    <><p className="mb-3 text-sm"><Link href={base} className="text-link underline">Social media</Link></p>
      <PageHeader title="Plan a month" description="Get one idea for each posting day, then change, skip or keep each one. Nothing is written until you say so." />
      {!brands?.length ? <Panel><Empty title="Add a brand first">Posts are planned for a brand.<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel>
        : <div className="grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
          <ActionForm action={requestPlan} className="space-y-6"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={randomUUID()} />
            <section className="space-y-4 rounded-xl border bg-surface p-5"><h2 className="text-lg">What to talk about</h2>
              <Field label="Focus for these posts" hint="A new product, an offer, a season. A few sentences are enough." htmlFor="about"><textarea id="about" name="about" rows={4} required minLength={5} maxLength={1000} aria-describedby="about-hint" className="field" /></Field>
              <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Brand" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} /><SelectField label="Language" name="language" defaultValue="en" options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} /></div></section>
            <section className="space-y-4 rounded-xl border bg-surface p-5"><h2 className="text-lg">When to post</h2>
              <div className="grid gap-4 sm:grid-cols-3"><TextField label="First day" name="from" type="date" required min={day(0)} defaultValue={day(1)} /><TextField label="Last day" name="to" type="date" required min={day(0)} defaultValue={day(30)} /><TextField label="Time (India)" name="time" type="time" required defaultValue="10:00" /></div>
              <fieldset><legend className="text-sm font-medium">Days of the week</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{WEEKDAYS.map((d, i) => <label key={d} className="flex items-center gap-2 text-sm"><input type="checkbox" name="weekdays" value={i + 1} defaultChecked={[0, 2, 4].includes(i)} className="size-4" />{d}</label>)}</div></fieldset>
              <fieldset><legend className="text-sm font-medium">Channels</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{channels.map((c) => <label key={c.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="channels" value={c.key} defaultChecked={["instagram", "facebook"].includes(c.key)} className="size-4" />{c.name}</label>)}</div></fieldset></section>
            <section className="space-y-4 rounded-xl border bg-surface p-5"><div><h2 className="text-lg">On every post (optional)</h2><p className="mt-1 text-sm text-muted">Printed exactly as you type them.</p></div>
              <div className="grid gap-4 sm:grid-cols-2"><TextField label="Phone or WhatsApp" name="phone" maxLength={40} /><TextField label="Website" name="website" maxLength={120} /><TextField label="Your hashtags" name="hashtags" maxLength={200} /></div></section>
            <div className="space-y-3"><Submit size="lg" pendingLabel="Starting…">Make the plan</Submit><p className="max-w-prose text-sm text-muted">{credits ? "The plan uses one AI credit, and each post AI writes from it uses one more." : "AI isn’t available now, so ideas come from what you’ve written here and in your brand guide. Days without an idea are left for you to fill in."}</p></div>
          </ActionForm>
          <div className="space-y-5"><Panel title="It works better when"><ul className="list-disc space-y-2 pl-4 text-sm text-muted"><li>Your <Link href={`/app/${slug}/brands`} className="text-link underline">brand guide</Link> says what you sell and why people choose you.</li><li>Festivals, sales and events are on your <Link href={`/app/${slug}/calendar`} className="text-link underline">calendar</Link>. The plan uses them, and doesn’t guess festival dates.</li></ul></Panel>
            {Boolean(plans?.length) && <Panel title="Your plans"><ul className="-my-3 divide-y">{plans!.map((p) => { const [label, tone] = COMMAND_STATUS[p.status]!; return <li key={p.id}><Link href={`${base}/plan/${p.id}`} className="block py-3 hover:text-link"><span className="flex items-start justify-between gap-3"><span className="font-medium">{p.brands?.name}</span><Badge tone={tone}>{label}</Badge></span><span className="block text-sm text-muted">{dayName(p.from_day)} to {dayName(p.to_day)}. Made {dateTime(p.created_at)}</span></Link></li>; })}</ul></Panel>}</div>
        </div>}</>
  );
}
