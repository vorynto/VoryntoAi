import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { startAutopay } from "@/app/checkout/actions";
import { ButtonLink, Empty, TextField, Notice, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { autopayGateway } from "@/lib/payments";
import { errorMessage } from "@/lib/errors";
import { getCatalog, onSale } from "@/lib/catalog";
import { date, humanize, intervalMonths, INTERVALS, intervalUnit, money, type Interval } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { cancelAddon, clearScheduled, scheduleChange, setCancellation, stopAutopay } from "../../actions";
export const metadata = { title: "Subscription & Billing" };
export default async function Billing({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ updated?: string; autopay?: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); if (!w.can("billing.view")) notFound();
  const t = w.tenant.id; const manage = w.can("billing.manage") && w.tenant.status === "active";
  const [{ plans, features, addons }, { data: sub }, { data: mine }, { data: invoices }, { data: orders }, { data: notes }, { data: auto }, { data: autoCharges }] = await Promise.all([getCatalog(),
    w.db.from("subscriptions").select("*, plan:plan_versions!subscriptions_plan_version_id_fkey(plan_id, plans!plan_versions_plan_id_fkey(name, code)), next:plan_versions!subscriptions_scheduled_plan_version_id_fkey(plans!plan_versions_plan_id_fkey(name))").eq("tenant_id", t).maybeSingle(),
    w.db.from("subscription_addons").select("*, addons(name)").eq("tenant_id", t).order("created_at"), w.db.from("invoices").select("id, number, issued_at, total_minor, currency").eq("tenant_id", t).order("issued_at", { ascending: false }).limit(50),
    w.db.from("orders").select("id, kind, status, total_minor, currency, created_at").eq("tenant_id", t).order("created_at", { ascending: false }).limit(20),
    w.db.from("credit_notes").select("id, number, invoice_number, issued_at, total_minor, currency").eq("tenant_id", t).order("issued_at", { ascending: false }).limit(50),
    w.db.from("autopay_mandates").select("id, label, limit_minor, currency").eq("tenant_id", t).eq("status", "active").maybeSingle(), w.db.from("autopay_charges").select("mandate_id, status, amount_minor, currency, charge_after, period_end").eq("tenant_id", t).order("created_at", { ascending: false }).limit(1)]);
  if (!sub) return <><PageHeader title="Subscription & Billing" /><Empty title="No subscription yet" /></>;
  const plan = sub.plan?.plans; const interval = sub.billing_interval as Interval; const live = ["active", "past_due", "grace_period"].includes(sub.status) && sub.amount_minor > 0;
  const now = new Date().getTime(); const end = Date.parse(sub.current_period_end); const renewable = live && !(sub.scheduled_plan_version_id && end > now) && end - now < 30 * 864e5;
  const active = (mine ?? []).filter((a) => !a.expires_at || Date.parse(a.expires_at) > now); const hidden = <input type="hidden" name="slug" value={slug} />;
  const offer = manage && live && !auto && !sub.cancel_at_period_end && autopayGateway() ? await w.db.rpc("autopay_offer", { p_tenant: t }) : null; const terms = offer?.data as { total_minor: number; limit_minor: number; currency: string } | null | undefined;
  const last = autoCharges?.[0]?.mandate_id === auto?.id ? autoCharges?.[0] : undefined; const said = (await searchParams).autopay;
  const rate = (amount: number, i: Interval) => amount / intervalMonths[i];
  return (
    <>
      <PageHeader title="Subscription & Billing" />
      <div className="grid gap-5">
        {(await searchParams).updated && <Notice title="All done">Your purchase is active.</Notice>}
        <Panel><div className="flex flex-wrap items-start justify-between gap-5"><div><div className="flex items-center gap-3"><h2 className="text-xl">{plan?.name}</h2><StatusBadge status={sub.status} /></div>
          <p className="mt-1.5 text-muted">{sub.status === "trialing" ? `Free trial until ${date(sub.trial_ends_at)}` : sub.amount_minor ? `${money(sub.amount_minor, sub.currency)} a ${intervalUnit[interval]} plus GST` : "No charge"}{sub.status !== "trialing" && `, ${live && !sub.cancel_at_period_end ? "renews" : end > now ? "ends" : "ended"} ${date(sub.current_period_end)}`}</p>
          {sub.next && <p className="mt-2 text-sm">Changes to <strong>{sub.next.plans?.name}</strong> ({INTERVALS[sub.scheduled_interval as Interval].toLowerCase()}) on {date(sub.current_period_end)}. You can renew from that date.</p>}</div>
          {manage && <div className="flex flex-wrap items-start gap-2">{renewable && <ButtonLink href={`/checkout?workspace=${slug}&kind=renewal`}>Renew now</ButtonLink>}{sub.next && <ActionForm action={clearScheduled}>{hidden}<Submit variant="secondary">Keep current plan</Submit></ActionForm>}
            {["active", "trialing", "past_due", "grace_period"].includes(sub.status) && <ActionForm action={setCancellation} confirm={sub.cancel_at_period_end ? undefined : "Cancel at the end of this period? Your data is kept, but the workspace becomes read-only."}>{hidden}<input type="hidden" name="cancel" value={sub.cancel_at_period_end ? "0" : "1"} /><Submit variant="secondary">{sub.cancel_at_period_end ? "Resume subscription" : "Cancel subscription"}</Submit></ActionForm>}</div>}</div></Panel>

        {(auto || offer) && <Panel title="Automatic renewal" description={auto ? undefined : "Your plan renews by itself, so nobody has to remember."}>
          {said === "no" && !auto && <div className="mb-4"><Notice tone="warn" title="Not turned on">It wasn’t approved, so nothing changes. You’ll renew yourself as before.</Notice></div>}{said === "on" && !auto && <div className="mb-4"><Notice title="Waiting for your bank">It turns on here as soon as your bank confirms.</Notice></div>}
          {auto ? <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="font-medium">On, using {auto.label ?? "your approved payment method"}</p>
              <p className="mt-1 text-sm text-muted">{last?.status === "planned" ? `${money(last.amount_minor, last.currency)} will be charged on or after ${date(last.charge_after)}.` : last?.status === "sent" ? `${money(last.amount_minor, last.currency)} is being charged now.` : last?.status === "failed" && last.period_end === sub.current_period_end ? "The last charge didn’t go through. Pay with Renew now to be safe." : last?.status === "skipped" && last.period_end === sub.current_period_end ? "This renewal is above the limit you approved, so please pay it yourself." : sub.cancel_at_period_end ? "Nothing will be charged, because the subscription ends with this period." : "We email you the amount and date before each charge."} Never more than {money(auto.limit_minor, auto.currency)} at once.</p></div>
              {manage && <ActionForm action={stopAutopay} confirm="Turn off automatic renewal? You’ll need to renew yourself.">{hidden}<Submit variant="secondary">Turn off</Submit></ActionForm>}</div>
            : terms ? <ActionForm action={startAutopay} className="max-w-xl">{hidden}<p>Today your renewal is {money(terms.total_minor, terms.currency)} including GST. You approve charges up to {money(terms.limit_minor, terms.currency)}, so small price or plan changes don’t stop it.</p><div className="mt-4"><TextField label="Mobile number linked to your card or UPI" name="phone" type="tel" autoComplete="tel" required /></div><Submit className="mt-4">Turn on</Submit></ActionForm>
            : <p className="text-sm text-muted">{errorMessage(offer?.error)}</p>}</Panel>}

        {manage && <Panel title={live ? "Change plan" : "Choose a plan"} className="scroll-mt-24" description={live ? "Upgrades start now and you pay the difference for the time left. Lower plans start at your next renewal." : "Your workspace opens up as soon as payment is confirmed."}><div id="plans" className="divide-y">
          {plans.filter((p) => !p.is_contact_sales).flatMap((p) => p.prices.filter((x) => x.currency === sub.currency).map((pr) => { const current = live && p.version_id === sub.plan_version_id && pr.interval === interval; const samePlan = p.code === plan?.code;
            const immediate = pr.interval === interval ? pr.amount_minor > sub.amount_minor : rate(pr.amount_minor, pr.interval) >= rate(sub.amount_minor, interval) || (samePlan && intervalMonths[pr.interval] > intervalMonths[interval]);
            return <div key={p.code + pr.interval} className="flex flex-wrap items-center justify-between gap-3 py-3.5"><div><p className="font-medium">{p.name}, {INTERVALS[pr.interval].toLowerCase()}</p><p className="text-sm text-muted">{money(pr.amount_minor)} a {intervalUnit[pr.interval]} plus GST</p></div>
              {current ? <span className="text-sm font-semibold text-muted">Current plan</span> : !live ? <ButtonLink size="sm" href={`/checkout?workspace=${slug}&kind=activate&plan=${p.code}&interval=${pr.interval}`}>Choose</ButtonLink> : sub.status === "active" && immediate ? <ButtonLink size="sm" href={`/checkout?workspace=${slug}&kind=change&plan=${p.code}&interval=${pr.interval}`}>{samePlan ? "Switch" : "Upgrade"}</ButtonLink>
                : <ActionForm action={scheduleChange}>{hidden}<input type="hidden" name="version" value={p.version_id} /><input type="hidden" name="interval" value={pr.interval} /><Submit variant="secondary" size="sm">Switch at renewal</Submit></ActionForm>}</div>; }))}
        </div><p className="mt-4 border-t pt-4 text-sm text-muted">Need more? <Link href="/enterprise-sales" className="text-link underline">Ask about Enterprise</Link></p></Panel>}

        <Panel title="Add-ons">{active.length > 0 && <ul className="mb-5 divide-y">{active.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{a.addons?.name} × {a.quantity}</p><p className="text-sm text-muted">{a.expires_at ? `Until ${date(a.expires_at)}` : `${money(a.unit_amount_minor * a.quantity)} a month, renews with your plan`}</p></div>{manage && a.billing === "recurring" && !a.cancelled_at && <ActionForm action={cancelAddon} confirm="Stop this add-on at the end of the period?">{hidden}<input type="hidden" name="id" value={a.id} /><Submit variant="secondary" size="sm">Don’t renew</Submit></ActionForm>}</li>)}</ul>}
          {manage && sub.status === "active" && end > now ? <ul className="grid gap-x-8 sm:grid-cols-2">{addons.filter((a) => onSale(a, features)).filter((a) => { const f = features.find((x) => x.key === a.feature_key)!; return !(f.limit_type === "boolean" && w.feature(f.key)?.has_access) && (!f.requires_feature || w.feature(f.requires_feature)?.has_access); }).map((a) => <li key={a.id} className="flex items-center justify-between gap-3 border-t py-3"><div><p className="font-medium">{a.name}</p><p className="text-sm text-muted">{money(a.amount_minor)} {a.billing === "recurring" ? "a month" : "one time"}</p></div><ButtonLink size="sm" variant="secondary" href={`/checkout?workspace=${slug}&kind=addon&addon=${a.code}`}>Add</ButtonLink></li>)}</ul> : !active.length && <p className="text-sm text-muted">Add-ons can be bought once you have an active paid plan.</p>}</Panel>

        <Panel title="Invoices">{invoices?.length ? <Table head={["Number", "Date", "Amount", ""]}>{invoices.map((i) => <tr key={i.id}><td className="font-medium">{i.number}</td><td>{date(i.issued_at)}</td><td>{money(i.total_minor, i.currency)}</td><td className="text-right"><Link href={`/app/${slug}/billing/invoices/${i.id}`} className="font-semibold text-link">View</Link></td></tr>)}</Table> : <p className="text-sm text-muted">Invoices appear here after your first payment.</p>}</Panel>
        {!!notes?.length && <Panel title="Refunds"><Table head={["Credit note", "For invoice", "Date", "Amount", ""]}>{notes.map((n) => <tr key={n.id}><td className="font-medium">{n.number}</td><td>{n.invoice_number}</td><td>{date(n.issued_at)}</td><td>{money(n.total_minor, n.currency)}</td><td className="text-right"><Link href={`/app/${slug}/billing/credit-notes/${n.id}`} className="font-semibold text-link">View</Link></td></tr>)}</Table></Panel>}
        {!!orders?.length && <Panel title="Orders"><Table head={["Date", "Type", "Amount", "Status"]}>{orders.map((o) => <tr key={o.id}><td>{date(o.created_at)}</td><td>{humanize(o.kind === "new" ? "first purchase" : o.kind)}</td><td>{money(o.total_minor, o.currency)}</td><td><StatusBadge status={o.status} /></td></tr>)}</Table></Panel>}
      </div>
    </>
  );
}
