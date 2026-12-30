import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Field, PageHeader, Panel, TextField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { MODES, type Mode } from "@/lib/whatsapp";
import { deleteQuickReply, saveNumber, saveQuickReply } from "../actions";
export const metadata = { title: "WhatsApp settings" };
export default async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const f = w.feature("module.whatsapp"); if (!f?.has_access || f.release_status === "in_development" || !w.can("integrations.manage")) notFound();
  const [numbers, quick] = await Promise.all([w.db.from("whatsapp_numbers").select("*, brands(name)").eq("tenant_id", w.tenant.id).order("created_at"), w.db.from("whatsapp_quick_replies").select("id, title, body").eq("tenant_id", w.tenant.id).order("title")]); if (numbers.error ?? quick.error) throw new Error((numbers.error ?? quick.error)!.message);
  const hidden = <input type="hidden" name="slug" value={slug} />, base = `/app/${slug}/modules/whatsapp`;
  const words = (r?: { id: string; title: string; body: string }) => <ActionForm action={saveQuickReply} resetOnOk={!r} className="space-y-3">{hidden}{r && <input type="hidden" name="reply" value={r.id} />}<TextField label="Name" name="title" id={`title-${r?.id ?? "new"}`} required maxLength={60} defaultValue={r?.title} /><Field label="Message" htmlFor={`body-${r?.id ?? "new"}`}><textarea id={`body-${r?.id ?? "new"}`} name="body" rows={3} required maxLength={1000} defaultValue={r?.body} className="field" /></Field><Submit size="sm">{r ? "Save reply" : "Add quick reply"}</Submit></ActionForm>;
  return (
    <><Link href={base} className="text-sm font-semibold text-link">All chats</Link><div className="mt-2"><PageHeader title="WhatsApp settings" /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">{numbers.data.map((n) => { const at = (k: string) => `${k}-${n.id}`; return (
          <Panel key={n.id} title={n.kind === "practice" ? `Practice, ${n.brands?.name}` : n.name} description={n.kind === "practice" ? "Nothing is sent to WhatsApp from here." : `${n.phone}, ${n.brands?.name}`} action={n.status === "off" ? <Badge tone="danger">Off</Badge> : <Badge tone="good">On</Badge>}>
            <ActionForm key={n.updated_at} action={saveNumber} className="space-y-5">{hidden}<input type="hidden" name="number" value={n.id} />
              {n.kind === "practice" ? <input type="hidden" name="name" value={n.name} /> : <TextField label="Name" name="name" id={at("name")} required maxLength={80} defaultValue={n.name} />}
              <fieldset><legend className="text-sm font-medium">Who answers</legend><div className="mt-2 space-y-2.5">{(Object.keys(MODES) as Mode[]).reverse().map((m) => <label key={m} className="flex items-start gap-2.5 text-sm"><input type="radio" name="mode" value={m} defaultChecked={n.mode === m} className="mt-0.5 size-4" /><span><span className="font-medium">{MODES[m][0]}</span><span className="block text-muted">{MODES[m][1]}</span></span></label>)}</div></fieldset>
              <Field label="How the assistant introduces itself" htmlFor={at("intro")} hint="Sent with its first answer, so customers know it’s automated."><textarea id={at("intro")} name="intro" rows={2} maxLength={300} defaultValue={n.intro} aria-describedby={`${at("intro")}-hint`} className="field" /></Field>
              <Field label="What it says when it passes a chat to your team" htmlFor={at("handover")} hint="Leave empty to say nothing."><textarea id={at("handover")} name="handover" rows={2} maxLength={500} defaultValue={n.handover} aria-describedby={`${at("handover")}-hint`} className="field" /></Field>
              {n.kind === "cloud" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="make_leads" defaultChecked={n.make_leads} className="size-4" />Add new customers to leads</label> : n.make_leads && <input type="hidden" name="make_leads" value="on" />}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="on" defaultChecked={n.status === "on"} className="size-4" />Switched on</label><Submit>Save settings</Submit></ActionForm></Panel>); })}
          {!numbers.data.length && <Empty title="Nothing to set up yet"><Link href={base} className="text-link underline">Start with a practice chat</Link></Empty>}
        </div>
        <div className="space-y-5">
          <Panel title="Quick replies" description="Ready-made answers your team can pick and edit before sending.">{quick.data && quick.data.length > 0 && <ul className="mb-5 divide-y border-b">{quick.data.map((r) => <li key={r.id} className="py-3"><p className="text-sm font-medium break-words">{r.title}</p><p className="mt-0.5 text-sm break-words whitespace-pre-line text-muted">{r.body}</p><div className="mt-1 flex flex-wrap items-start gap-x-2"><details className="grow"><summary className="py-1.5 text-sm font-semibold text-link">Edit<span className="sr-only"> {r.title}</span></summary><div className="mt-2">{words(r)}</div></details><ActionForm action={deleteQuickReply} confirm={`Delete “${r.title}”?`}>{hidden}<input type="hidden" name="reply" value={r.id} /><Submit size="sm" variant="ghost">Delete<span className="sr-only"> {r.title}</span></Submit></ActionForm></div></li>)}</ul>}{words()}</Panel>
          <Panel title="Connect a real number"><p className="text-sm text-muted">This needs a WhatsApp Business account approved by Meta, and our team sets it up with you. It isn’t open to everyone yet.</p><p className="mt-3 text-sm"><Link href={`/app/${slug}/support/new`} className="font-semibold text-link">Ask our team</Link></p></Panel>
        </div>
      </div></>
  );
}
