import { CallToAction, Faqs, JsonLd, PageIntro, Section } from "@/components/site/bits";
import { PricingPlans } from "@/components/site/pricing";
import { ReleaseBadge, cx } from "@/components/ui";
import { getCatalog, onSale, limitLabel, price } from "@/lib/catalog";
import { toPairs } from "@/lib/content/words";
import { getWords } from "@/lib/site";
import { money } from "@/lib/format";
export const metadata = { title: "Pricing", description: "Compare plans, limits and add-ons. Upgrade any time and pay only the difference.", alternates: { canonical: "/pricing" } };
export default async function Pricing() {
  const { plans, features, addons, settings } = await getCatalog();
  const groups = [["Workspace", "workspace"], ["Modules", "module"], ["Monthly quotas and accounts", "usage"], ["Extras", "capability"]] as const;
  const offers = plans.flatMap((p) => { const m = price(p, "monthly"); return m ? [{ "@type": "Offer", name: p.name, price: m / 100, priceCurrency: "INR", url: `${process.env.NEXT_PUBLIC_SITE_URL}/pricing` }] : []; });
  return (
    <>
      <PageIntro title="Pay for the plan, add only what you need"><p>Prices exclude GST. Ad spend, WhatsApp and call charges are separate.</p></PageIntro>
      <Section className="pt-8! pb-10!"><PricingPlans plans={plans} features={features} /></Section>
      {plans.length > 0 && <Section title="Compare every limit" className="bg-surface">
        <div className="-mx-5 overflow-x-auto px-5" tabIndex={0} role="group" aria-label="Plan comparison">
          <table className="w-full min-w-2xl text-sm tabular-nums">
            <thead><tr className="text-left"><th scope="col" className="py-3 pr-4"><span className="sr-only">Feature</span></th>{plans.map((p) => <th key={p.code} scope="col" className="px-3 py-3 text-base">{p.name}</th>)}</tr></thead>
            {groups.map(([title, cat]) => (
              <tbody key={cat}><tr><th scope="rowgroup" colSpan={plans.length + 1} className="pt-8 pb-2 text-left text-muted">{title}</th></tr>
                {features.filter((f) => f.category === cat).map((f) => <tr key={f.key} className="border-t"><th scope="row" className="py-3 pr-4 text-left font-medium">{f.name}{f.release_status !== "available" && <span className="ml-2"><ReleaseBadge status={f.release_status} /></span>}</th>{plans.map((p) => { const l = limitLabel(f, p.entitlements[f.key]); return <td key={p.code} className={cx("px-3 py-3", !l && "text-muted")}>{l ?? "–"}</td>; })}</tr>)}
              </tbody>
            ))}
          </table>
        </div>
      </Section>}
      {addons.length > 0 && <Section title="Add-ons" intro="Buy these from Billing once your workspace is set up."><ul className="grid gap-x-10 sm:grid-cols-2">{addons.map((a) => <li key={a.id} className="flex justify-between gap-4 border-t py-4"><span><span className="font-semibold">{a.name}</span><span className="block text-sm text-muted">{a.description}{!onSale(a, features) && " On sale when the module is released."}</span></span><span className="text-right whitespace-nowrap tabular-nums">{money(a.amount_minor, a.currency)}<span className="block text-sm text-muted">{a.billing === "recurring" ? "a month" : "one time"}</span></span></li>)}</ul></Section>}
      <Section title="Pricing questions" className="pt-0!"><Faqs items={toPairs((await getWords("faq")).items!)} /></Section>
      <CallToAction />
      {offers.length > 0 && <JsonLd data={{ "@context": "https://schema.org", "@type": "Product", name: settings.branding.product_name, offers }} />}
    </>
  );
}
