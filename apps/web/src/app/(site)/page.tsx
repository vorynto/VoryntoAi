import Link from "next/link";
import { CallToAction, Faqs, JsonLd, Section, faqSchema } from "@/components/site/bits";
import { PlanRun } from "@/components/site/plan-run";
import { PricingPlans } from "@/components/site/pricing";
import { ButtonLink, ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { industries } from "@/lib/content/industries";
import { services } from "@/lib/content/services";
import { levels } from "@/lib/content/site";
import { getSite, getWords } from "@/lib/site";
import { toPairs, wordsFor } from "@/lib/content/words";

export const metadata = { alternates: { canonical: "/" } };
export default async function Home() {
  const { plans, features, settings } = await getCatalog();
  const [t, faq, site] = await Promise.all([getWords("home"), getWords("faq"), getSite()]); const faqs = toPairs(faq.items!), headline = (slug: string) => wordsFor(`service-${slug}`, site.words[`service-${slug}`]?.text).headline;
  const status = new Map(features.map((f) => [f.key, f.release_status]));
  return (
    <>
      <section className="wrap grid items-center gap-12 pt-12 pb-16 sm:pt-20 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <h1 className="text-4xl leading-[1.08] sm:text-6xl">{t.headline}</h1>
          <p className="mt-6 max-w-xl text-lg text-muted">{t.intro}</p>
          <div className="mt-8 flex flex-wrap gap-3"><ButtonLink href="/pricing" size="lg">Get started</ButtonLink><ButtonLink href="/demo" size="lg" variant="secondary">Book a demo</ButtonLink></div>
        </div>
        <PlanRun />
      </section>

      <Section title={t.services_title} intro={t.services_intro} className="border-t bg-surface">
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {services.map((s) => (
            <li key={s.slug} className="border-t"><Link href={`/services/${s.slug}`} className="group block py-5"><span className="flex items-center justify-between gap-3"><span className="text-lg font-semibold group-hover:text-link">{s.title}</span><ReleaseBadge status={status.get(s.feature) ?? "in_development"} /></span><span className="mt-1 block text-muted">{headline(s.slug)}</span></Link></li>
          ))}
        </ul>
      </Section>

      <Section title={t.levels_title} intro={t.levels_intro}>
        <ol className="grid gap-px overflow-hidden rounded-xl border bg-line md:grid-cols-5">
          {levels.map(([t, d], i) => <li key={t} className="bg-surface p-5"><span className="block h-1.5 rounded-full bg-sunken"><span className="block h-full rounded-full bg-brand" style={{ width: `${4 + i * 24}%` }} /></span><h3 className="mt-4">{t}</h3><p className="mt-1.5 text-sm text-muted">{d}</p></li>)}
        </ol>
      </Section>

      <Section title="Shaped for your industry" className="bg-surface">
        <ul className="flex flex-wrap gap-2.5">{industries.map((i) => <li key={i.slug}><Link href={`/industries/${i.slug}`} className="block rounded-lg border bg-bg px-4 py-2.5 font-medium hover:border-brand hover:text-link">{i.name}</Link></li>)}</ul>
      </Section>

      <Section title="Plans" intro={<>All prices exclude GST. <Link href="/pricing" className="text-link underline">Compare every limit</Link>.</>}><PricingPlans plans={plans} features={features} compact /></Section>
      <Section title="Questions people ask first" className="pt-0!"><Faqs items={faqs.slice(0, 5)} /></Section>
      <CallToAction />
      <JsonLd data={faqSchema(faqs.slice(0, 5))} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "SoftwareApplication", name: settings.branding.product_name, applicationCategory: "BusinessApplication", operatingSystem: "Web" }} />
    </>
  );
}
