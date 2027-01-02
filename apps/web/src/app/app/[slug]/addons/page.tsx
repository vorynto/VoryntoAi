import Link from "next/link";
import { AddonCards } from "@/components/site/addons";
import { Badge, ButtonLink, Empty, Notice, PageHeader, Panel } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { getWorkspace } from "@/lib/session";
export const metadata = { title: "Add-on Marketplace" };
export default async function Addons({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await getWorkspace(slug), { addons, features } = await getCatalog();
  const { data: sub } = w.can("billing.view") ? await w.db.from("subscriptions").select("status, current_period_end").eq("tenant_id", w.tenant.id).maybeSingle() : { data: null };
  const buyer = w.can("billing.manage"), ready = buyer && w.tenant.status === "active" && sub?.status === "active" && Date.parse(sub.current_period_end) > new Date().getTime();
  return (
    <><PageHeader title="Add-on Marketplace" description="Extend your plan with more capacity or another service. Prices exclude GST." action={w.can("billing.view") && <ButtonLink href={`/app/${slug}/billing`} variant="secondary">Subscription & billing</ButtonLink>} />
      {!ready && addons.length > 0 && <div className="mb-[18px]"><Notice>{buyer ? "Add-ons can be bought once you have an active paid plan." : "Only someone who manages billing can buy add-ons. Ask your company owner."}</Notice></div>}
      {addons.length ? <AddonCards addons={addons} features={features} action={(a, sold) => {
        const f = w.feature(a.feature_key), needs = f?.requires_feature ? w.feature(f.requires_feature) : undefined;
        if (!sold) return <span className="text-muted">On sale when the service is released.</span>; if (f?.limit_type === "boolean" && f.has_access) return <Badge tone="good">Already included</Badge>;
        if (needs && !needs.has_access) return <Link href={`/app/${slug}/modules/${needs.feature_key.replace("module.", "")}`} className="text-link">Needs {needs.name}</Link>;
        return ready ? <ButtonLink size="sm" variant="secondary" href={`/checkout?workspace=${slug}&kind=addon&addon=${a.code}`}>Add</ButtonLink> : null;
      }} /> : <Panel><Empty title="No add-ons yet">Need more than your plan gives? <Link href={`/app/${slug}/support`} className="text-link underline">Ask us</Link>.</Empty></Panel>}</>
  );
}
