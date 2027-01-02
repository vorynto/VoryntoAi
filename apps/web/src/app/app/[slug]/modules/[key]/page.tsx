import Link from "next/link";
import { notFound } from "next/navigation";
import { TileIcon } from "@/components/icon";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, Notice, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { getCatalog, onSale, price } from "@/lib/catalog";
import { services } from "@/lib/content/services";
import { money, number } from "@/lib/format";
import { servicePath } from "@/lib/nav";
import { getWorkspace } from "@/lib/session";
import { requestUpgrade } from "../../../actions";
type P = { params: Promise<{ slug: string; key: string }> };
export async function generateMetadata({ params }: P) { const { slug, key } = await params; return { title: (await getWorkspace(slug)).feature(`module.${key}`)?.name }; }
export default async function Module({ params }: P) {
  const { slug, key } = await params; const w = await getWorkspace(slug); const f = w.feature(`module.${key}`); if (!f) notFound();
  const { plans, addons, features } = await getCatalog(); const s = services.find((x) => x.feature === f.feature_key);
  const quotas = w.entitlements.filter((e) => e.requires_feature === f.feature_key && e.has_access);
  const buy = w.can("billing.manage"); const addon = addons.find((a) => a.feature_key === f.feature_key); const inPlans = plans.filter((p) => p.entitlements[f.feature_key] && !p.is_contact_sales);
  const plan = f.has_access ? null : (await w.db.from("subscriptions").select("plan:plan_versions!subscriptions_plan_version_id_fkey(plans!plan_versions_plan_id_fkey(name))").eq("tenant_id", w.tenant.id).maybeSingle()).data?.plan?.plans?.name;
  return (
    <>
      <PageHeader title={f.name} description={f.description} action={f.has_access ? <ReleaseBadge status={f.release_status} /> : <Badge>Not in your plan</Badge>} />
      <div className="grid gap-5">
        {f.has_access ? (
          <>
            <Notice title="Included in your plan, not released yet">We’re still building this module. It will open here when it’s ready, and your quota isn’t used until then.</Notice>
            {quotas.length > 0 && <Panel title="Your allowance"><ul className="divide-y text-sm">{quotas.map((q) => <li key={q.feature_key} className="flex justify-between py-2.5"><span>{q.name}</span><span className="tabular-nums">{q.is_unlimited ? "Unlimited" : `${number(q.limit_value ?? 0)}${q.limit_type === "monthly" ? " a month" : ""}`}</span></li>)}</ul></Panel>}
          </>
        ) : ["suspended", "subscription_expired"].includes(f.state) ? <Notice tone="danger">This isn’t available while the workspace is read-only.</Notice> : (
          <div className="card max-w-[650px]"><TileIcon name="lock" /><h2 className="mt-4 text-[21px]">Unlock {f.name}</h2><p className="mt-1 text-muted">{plan ? `Your current plan, ${plan}, doesn’t include it.` : "Your plan doesn’t include it."}{s && <> <Link href={servicePath({ feature: f.feature_key })} className="font-semibold text-link">View service</Link></>}</p>{f.release_status === "in_development" && <p className="mt-2 text-sm text-muted">It’s still in development, so you can’t use it yet even after upgrading.</p>}
            <ul className="mt-4 divide-y border-t">
              {addon && <li className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="font-medium">As an add-on</span><span className="block text-sm text-muted">{money(addon.amount_minor)} a month, on top of your plan</span></span>{!onSale(addon, features) ? <span className="text-sm text-muted">On sale when released</span> : buy && <ButtonLink size="sm" href={`/checkout?workspace=${slug}&kind=addon&addon=${addon.code}`}>Buy add-on</ButtonLink>}</li>}
              {inPlans.map((p) => <li key={p.code} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="font-medium">With {p.name}</span><span className="block text-sm text-muted">{price(p, "monthly") !== undefined ? `${money(price(p, "monthly")!)} a month` : p.description}</span></span>{buy && <ButtonLink size="sm" variant="secondary" href={`/app/${slug}/billing#plans`}>Compare</ButtonLink>}</li>)}
              {!addon && !inPlans.length && <li className="py-3 text-muted">Available through Enterprise. <Link href="/enterprise-sales" className="text-link underline">Talk to sales</Link></li>}
            </ul>
            {!buy && <ActionForm action={requestUpgrade} className="mt-4 border-t pt-5"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="feature" value={f.feature_key} /><p className="mb-3 text-sm text-muted">You don’t have permission to buy. We can ask your company owner for you.</p><Submit>Request this module</Submit></ActionForm>}
          </div>
        )}
        {s && <Panel title="What it does"><dl className="grid gap-5 sm:grid-cols-2">{s.capabilities.map(([t, d]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-0.5 text-sm text-muted">{d}</dd></div>)}</dl></Panel>}
      </div>
    </>
  );
}
