import { CallToAction, Faqs, JsonLd, PageIntro, Section } from "@/components/site/bits";
import { Compare } from "@/components/site/compare";
import { PricingPlans } from "@/components/site/pricing";
import { ButtonLink } from "@/components/ui";
import { getCatalog, price } from "@/lib/catalog";
import { toPairs } from "@/lib/content/words";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("pricing", "/pricing");
export default async function Pricing() {
  const { plans, features, addons, settings } = await getCatalog(), t = await getWords("pricing");
  const offers = plans.flatMap((p) => { const m = price(p, "monthly"); return m ? [{ "@type": "Offer", name: p.name, price: m / 100, priceCurrency: "INR", url: `${process.env.NEXT_PUBLIC_SITE_URL}/pricing` }] : []; });
  return (
    <>
      <PageIntro eyebrow="Pricing" title={t.title!}><p>{t.intro}</p></PageIntro>
      <div className="wrap"><PricingPlans plans={plans} features={features} /></div>
      {plans.length > 0 && <Section title={t.compare_title} action={<div className="flex flex-wrap gap-2.5"><ButtonLink href="/plan-comparison" size="sm" variant="secondary">Every limit</ButtonLink>{addons.length > 0 && <ButtonLink href="/add-ons" size="sm" variant="secondary">Add-ons</ButtonLink>}</div>}><Compare plans={plans} features={features} groups={[["Services", "module"]]} /></Section>}
      <Section line title={t.questions_title}><Faqs items={toPairs((await getWords("faq")).items!)} /></Section>
      <CallToAction />
      {offers.length > 0 && <JsonLd data={{ "@context": "https://schema.org", "@type": "Product", name: settings.branding.product_name, offers }} />}
    </>
  );
}
