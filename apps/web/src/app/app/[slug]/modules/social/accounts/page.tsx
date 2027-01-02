import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Notice, PageHeader, Panel } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { removeAccount, setAccount, startPractice } from "../actions";
export const metadata = { title: "Automatic posting" };
const CHANNELS = { facebook: "Facebook", instagram: "Instagram" } as const;
export default async function Accounts({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await getWorkspace(slug); if (!w.feature("module.social")?.has_access) notFound(); const setup = w.can("integrations.manage");
  const [brands, accounts] = await Promise.all([w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"), w.db.from("social_accounts").select("id, brand_id, channel, kind, name, is_on").eq("tenant_id", w.tenant.id).order("channel")]); if (brands.error ?? accounts.error) throw new Error((brands.error ?? accounts.error)!.message);
  const hidden = <input type="hidden" name="slug" value={slug} />;
  return (
    <><Link href={`/app/${slug}/modules/social`} className="text-sm font-semibold text-link">Calendar</Link><div className="mt-2"><PageHeader title="Automatic posting" description="Approved posts with a date can go out by themselves on Facebook and Instagram. You post on other channels yourself." /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]"><div className="space-y-5">
        {!accounts.data!.some((a) => a.kind === "meta") && <Notice title="Real accounts aren’t connected yet">You can practise today. Practice never publishes anything.</Notice>}
        {brands.data!.length ? brands.data!.map((b) => { const mine = accounts.data!.filter((a) => a.brand_id === b.id); return (
          <Panel key={b.id} title={b.name}>{mine.length ? <ul className="-my-3 divide-y">{mine.map((a) => { const channel = CHANNELS[a.channel as keyof typeof CHANNELS], own = <>{hidden}<input type="hidden" name="account" value={a.id} /></>; return (
            <li key={a.id} aria-label={`${b.name}, ${channel}`} className="flex flex-wrap items-center justify-between gap-3 py-3.5"><span className="min-w-0"><span className="font-medium break-words">{channel}{a.kind === "meta" && `, ${a.name}`}</span><span className="block text-sm text-muted">{a.kind === "practice" ? "Practice. Nothing is published." : "Posts are published for real."}</span></span>
              <span className="flex flex-wrap items-center gap-2"><Badge tone={a.is_on ? "good" : "neutral"}>{a.is_on ? "On" : "Off"}</Badge>{setup && <><ActionForm action={setAccount} confirm={!a.is_on && a.kind === "meta" ? `Switch on automatic posting for ${channel}? Approved posts will be published on ${a.name} when they’re due. Posts dated before now stay with you.` : undefined}>{own}<input type="hidden" name="on" value={a.is_on ? "no" : "yes"} /><Submit size="sm" variant="secondary">{a.is_on ? "Switch off" : "Switch on"}<span className="sr-only"> {channel}</span></Submit></ActionForm><ActionForm action={removeAccount} confirm={a.kind === "meta" ? `Disconnect ${a.name} from ${channel}? ${a.channel === "facebook" ? "Leads from its forms stop arriving too. " : ""}Our team has to connect it again.` : `Stop practising on ${channel}?`}>{own}<Submit size="sm" variant="ghost">{a.kind === "meta" ? "Disconnect" : "Remove"}<span className="sr-only"> {channel}</span></Submit></ActionForm></>}</span></li>); })}</ul>
            : setup ? <ActionForm action={startPractice}>{hidden}<input type="hidden" name="brand" value={b.id} /><Submit size="sm">Start practising</Submit></ActionForm> : <p className="text-sm text-muted">An administrator can start practising here.</p>}</Panel>); }) : <Empty title="Add a brand first"><Link href={`/app/${slug}/brands`} className="text-link underline">Open brands</Link></Empty>}</div>
        <Panel title="Connect your own Page"><p className="text-sm text-muted">This needs Meta’s approval, and our team sets it up with you. It isn’t open to everyone yet. We never ask for your password.</p><p className="mt-3 flex flex-wrap gap-4 text-sm font-semibold text-link"><Link href={`/app/${slug}/support/new`}>Ask our team</Link><Link href="/help-center/automatic-posting">How it works</Link></p></Panel>
      </div></>
  );
}
