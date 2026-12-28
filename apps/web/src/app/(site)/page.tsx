import Link from "next/link";
import { CallToAction, Faqs, JsonLd, Section, faqSchema } from "@/components/site/bits";
import { PlanRun } from "@/components/site/plan-run";
import { PricingPlans } from "@/components/site/pricing";
import { ButtonLink, ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { industries } from "@/lib/content/industries";
import { services } from "@/lib/content/services";
import { faqs, levels } from "@/lib/content/site";

export const metadata = { alternates: { canonical: "/" } };
export default async function Home() {
  const { plans, features, settings } = await getCatalog();
  const status = new Map(features.map((f) => [f.key, f.release_status]));
  return (
    <>
      <section className="wrap grid items-center gap-12 pt-12 pb-16 sm:pt-20 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <h1 className="text-4xl leading-[1.08] sm:text-6xl">Your marketing team, planned by AI and approved by you</h1>
          <p className="mt-6 max-w-xl text-lg text-muted">Tell {settings.branding.product_name} your goal and budget. Specialised agents plan the posters, posts, ads and follow-ups. Nothing is published or spent without your say.</p>
          <div className="mt-8 flex flex-wrap gap-3"><ButtonLink href="/pricing" size="lg">Get started</ButtonLink><ButtonLink href="/demo" size="lg" variant="secondary">Book a demo</ButtonLink></div>
        </div>
        <PlanRun />
      </section>

      <Section title="Everything a marketing department does, in one workspace" intro="Buy the whole set or only the parts you need. We release modules one at a time, and each shows where it stands today." className="border-t bg-surface">
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {services.map((s) => (
            <li key={s.slug} className="border-t"><Link href={`/services/${s.slug}`} className="group block py-5"><span className="flex items-center justify-between gap-3"><span className="text-lg font-semibold group-hover:text-link">{s.title}</span><ReleaseBadge status={status.get(s.feature) ?? "in_development"} /></span><span className="mt-1 block text-muted">{s.headline}</span></Link></li>
          ))}
        </ul>
      </Section>

      <Section title="You choose how much it does alone" intro="Start with suggestions. Give it more room when it has earned it. Spending caps and permissions are enforced by the platform at every level.">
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
