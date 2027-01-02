import { CallToAction, Faqs, JsonLd, PageIntro, Section } from "@/components/site/bits";
import { Compare } from "@/components/site/compare";
import { PricingPlans } from "@/components/site/pricing";
import { ButtonLink } from "@/components/ui";
import { getCatalog, price } from "@/lib/catalog";
import { toPairs } from "@/lib/content/words";
import { getWords } from "@/lib/site";
export const metadata = { title: "Pricing", description: "Compare plans, limits and add-ons. Upgrade any time and pay only the difference.", alternates: { canonical: "/pricing" } };
export default async function Pricing() {
  const { plans, features, addons, settings } = await getCatalog();
  const offers = plans.flatMap((p) => { const m = price(p, "monthly"); return m ? [{ "@type": "Offer", name: p.name, price: m / 100, priceCurrency: "INR", url: `${process.env.NEXT_PUBLIC_SITE_URL}/pricing` }] : []; });
  return (
    <>
      <PageIntro eyebrow="Pricing" title="Choose your marketing workspace."><p>Start with the services you need. Unlock more as your business grows. Prices exclude GST. Ad spend, WhatsApp and call charges are separate.</p></PageIntro>
      <div className="wrap"><PricingPlans plans={plans} features={features} /></div>
      {plans.length > 0 && <Section title="Compare service access." action={<div className="flex flex-wrap gap-2.5"><ButtonLink href="/plan-comparison" size="sm" variant="secondary">Every limit</ButtonLink>{addons.length > 0 && <ButtonLink href="/add-ons" size="sm" variant="secondary">Add-ons</ButtonLink>}</div>}><Compare plans={plans} features={features} groups={[["Services", "module"]]} /></Section>}
      <Section line title="Pricing questions."><Faqs items={toPairs((await getWords("faq")).items!)} /></Section>
      <CallToAction />
      {offers.length > 0 && <JsonLd data={{ "@context": "https://schema.org", "@type": "Product", name: settings.branding.product_name, offers }} />}
    </>
  );
}
