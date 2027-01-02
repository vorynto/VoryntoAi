import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { adContentSchema, isAdPlatform } from "@vorynto/poster/ads";
import { adDays } from "@/lib/ads";
import { date, dateTime, money } from "@/lib/format";
import { approvalModule } from "@/lib/notices";
import { getWorkspace } from "@/lib/session";
import { Decision } from "../modules/poster_design/decision";
import { ReadWords } from "../modules/_ads/plan-page";
import { getChannels } from "../modules/social/data";
export const metadata = { title: "Approvals" };
export default async function Approvals({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); if (!["creative.view", "social.view", "meta_ads.view", "google_ads.view", "email.manage", "approvals.decide"].some(w.can)) notFound();
  const select = "id, entity_type, entity_id, version_id, title, note, status, requested_at, decided_at, decision_note, sent_by_autopilot, decided_by_autopilot, brands(name), requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)" as const;
  const from = () => w.db.from("approvals").select(select).eq("tenant_id", w.tenant.id);
  const [waiting, done] = await Promise.all([from().eq("status", "pending").order("requested_at").limit(50), from().neq("status", "pending").order("decided_at", { ascending: false }).limit(25)]);
  if (waiting.error ?? done.error) throw new Error((waiting.error ?? done.error)!.message);
  const ids = (k: "entity_id" | "version_id") => waiting.data!.filter((a) => a.entity_type === "post").map((a) => a[k]);
  const [posts, versions, channels] = ids("entity_id").length ? await Promise.all([w.db.from("social_posts").select("id, scheduled_at").in("id", ids("entity_id")), w.db.from("social_post_versions").select("id, captions, design_version_id, asset_id").in("id", ids("version_id")), getChannels(w)]) : [{ data: [] }, { data: [] }, []];
  const isAd = (a: { entity_type: string }) => a.entity_type === "meta_ad" || a.entity_type === "google_ad"; const adIds = waiting.data!.filter(isAd).map((a) => a.entity_id); const ads = adIds.length ? await w.db.from("ad_plans").select("id, platform, daily_budget_minor, from_day, to_day, url, details, content, designs(approved_version_id)").in("id", adIds) : { data: [], error: null }; if (ads.error) throw new Error(ads.error.message);
  const mailIds = waiting.data!.filter((a) => a.entity_type === "email").map((a) => a.entity_id); const mails = mailIds.length ? await w.db.from("emails").select("id, subject, audience").in("id", mailIds) : { data: [], error: null }; if (mails.error) throw new Error(mails.error.message);
  const open = (a: { entity_type: string; entity_id: string }) => `/app/${slug}/modules/${approvalModule(a.entity_type)}/${a.entity_id}`; const may = (a: { entity_type: string }) => w.can("approvals.decide") && (!isAd(a) || w.can("ad_budgets.manage"));
  return (
    <><PageHeader title="Approvals" description="Posters and videos can’t be downloaded, posts can’t be marked as posted, ads can’t be marked as started, and emails can’t be sent, until someone approves them." />
      <div className="grid gap-5">
        {waiting.data!.length ? waiting.data!.map((a) => { const post = a.entity_type === "post", film = a.entity_type === "video", mail = mails.data!.find((x) => x.id === a.entity_id); const ad = ads.data!.find((x) => x.id === a.entity_id); const places = (ad?.details as { places?: string } | undefined)?.places; const v = versions.data?.find((x) => x.id === a.version_id); const at = posts.data?.find((x) => x.id === a.entity_id)?.scheduled_at; const picture = film || a.entity_type === "email" ? null : isAd(a) ? (ad?.designs?.approved_version_id ? `/api/designs/preview/${ad.designs.approved_version_id}?size=large` : null) : !post ? `/api/designs/preview/${a.version_id}?size=large` : v?.design_version_id ? `/api/designs/preview/${v.design_version_id}?size=large` : v?.asset_id ? `/api/assets/${v.asset_id}` : null; return (
          <section key={a.id} aria-label={a.title} className="grid gap-6 rounded-xl border bg-surface p-5 sm:grid-cols-[16rem_1fr]">
            {film ? <video src={`/api/videos/${a.entity_id}/file/${a.version_id}`} poster={`/api/videos/${a.entity_id}/file/${a.version_id}?cover=1`} controls playsInline preload="none" aria-label={`Video: ${a.title}`} className="max-h-96 w-full self-start rounded-lg bg-black" /> :
            /* eslint-disable-next-line @next/next/no-img-element -- private image */
            <Link href={open(a)} className="grid min-h-28 place-items-center self-start rounded-lg bg-sunken p-3">{picture ? <img src={picture} alt={`${post || ad ? "Picture for" : "Poster:"} ${a.title}`} className="max-h-72 max-w-full rounded shadow-sm" /> : <span className="text-sm text-muted">{mail ? "Open to read it" : "No picture"}</span>}</Link>}
            <div className="space-y-4"><div><h2 className="text-lg"><Link href={open(a)}>{a.title}</Link></h2><p className="mt-1 text-sm text-muted">{film ? "Video" : mail ? "Email" : post ? "Social post" : a.entity_type === "meta_ad" ? "Meta ad" : a.entity_type === "google_ad" ? "Google ad" : "Poster"} for {a.brands?.name}{post && at && `, to go out ${dateTime(at)}`}. Sent by {a.sent_by_autopilot ? "autopilot" : a.requester?.full_name || "a teammate"}, {dateTime(a.requested_at)}</p></div>
              {a.note && <blockquote className="rounded-lg bg-sunken px-4 py-3 text-sm whitespace-pre-line">{a.note}</blockquote>}
              {mail && <p className="text-sm">Subject: <strong className="break-words">{mail.subject}</strong><br />To: {mail.audience || "everyone who agreed"}</p>}
              {ad && isAdPlatform(ad.platform) && <><p className="text-sm">Spends <strong>{money(ad.daily_budget_minor)} a day</strong>, from {date(ad.from_day)} to {date(ad.to_day)}: at most <strong>{money(ad.daily_budget_minor * adDays(ad.from_day, ad.to_day))}</strong>. Shown in {places || "no particular place"}. Opens <span className="break-all">{ad.url}</span></p><ReadWords platform={ad.platform} content={adContentSchema.parse(ad.content)} /></>}
              {v && <dl className="space-y-3 text-sm">{channels.filter((c) => c.key in (v.captions as object)).map((c) => <div key={c.key}><dt className="font-semibold">{c.name}</dt><dd className="mt-1 break-words whitespace-pre-line">{(v.captions as Record<string, string>)[c.key] || "No caption"}</dd></div>)}</dl>}
              {may(a) ? <Decision slug={slug} approval={a.id} kind={film ? "video" : mail ? "email" : post ? "post" : isAd(a) ? "ad" : "design"} /> : <p className="text-sm text-muted">Waiting for someone who can approve.</p>}</div>
          </section>); }) : <Panel><Empty title="Nothing is waiting">Posters, videos, posts, ads and emails sent for approval appear here.</Empty></Panel>}
        {done.data!.length > 0 && <Panel title="Recent decisions"><Table head={["Item", "Decision", "By", "When", "Note"]}>{done.data!.map((a) => <tr key={a.id}><td><Link href={open(a)} className="font-medium text-link">{a.title}</Link></td><td><StatusBadge status={a.status === "rejected" ? "changes_requested" : a.status} /></td><td>{a.decided_by_autopilot ? <>Autopilot<span className="block text-sm text-muted">Allowed by {a.decider?.full_name || "a former member"}</span></> : a.decider?.full_name || "—"}</td><td className="whitespace-nowrap">{dateTime(a.decided_at)}</td><td className="max-w-xs">{a.decision_note || "—"}</td></tr>)}</Table></Panel>}
      </div></>
  );
}
