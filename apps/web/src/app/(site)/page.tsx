import Link from "next/link";
import { Fragment } from "react";
import { TileIcon, type IconName } from "@/components/icon";
import { CallToAction, JsonLd, Section, ServiceTiles } from "@/components/site/bits";
import { Orb } from "@/components/site/orb";
import { PricingPlans } from "@/components/site/pricing";
import { ButtonLink } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { industryPath } from "@/lib/content/addresses";
import { industries } from "@/lib/content/industries";
import { getWords } from "@/lib/site";

export const metadata = { alternates: { canonical: "/" } };
const steps: [IconName, string][] = [["google", "Understand your brand"], ["creative", "Plan & create"], ["check", "Review & approve"], ["meta", "Publish & optimize"], ["analytics", "Measure & learn"]];
export default async function Home() {
  const { plans, features, settings } = await getCatalog(), t = await getWords("home"), name = settings.branding.product_name;
  const at = t.headline!.trim().replace(/[.!?]$/, "").search(/[.!?]\s+[^.!?]*$/), [first, last] = at > 0 ? [t.headline!.slice(0, at + 1), t.headline!.slice(at + 1).trim()] : ["", t.headline!];
  return (
    <>
      <section className="wrap grid items-center gap-5 pt-12 pb-15 md:grid-cols-2 md:gap-[30px] md:pt-[55px] lg:min-h-[600px]">
        <div>
          <p className="eyebrow">The AI marketing operating system</p>
          <h1 className={first ? "text-[clamp(42px,5.6vw,82px)] leading-[1.01]! tracking-[-0.065em]!" : "display"}>{first}{first && " "}<span className={`gradient-text pb-1 ${first ? "block w-fit pr-2" : ""}`}>{last}</span></h1>
          <p className="mt-6 max-w-[570px] text-[19px] leading-relaxed text-muted">{t.intro}</p>
          <div className="mt-5 flex flex-wrap gap-5"><ButtonLink href="/signup" size="lg">Start your journey</ButtonLink><ButtonLink href="/demo" size="lg" variant="secondary" className="bg-transparent!">Explore the demo</ButtonLink></div>
          <p className="mt-[22px] text-[13px] text-muted">One workspace · Subscription-based access · Human approval controls</p>
        </div>
        <Orb letter={name.charAt(0).toUpperCase()} />
      </section>
      <Section line eyebrow="The connected toolkit" title={t.services_title} intro={t.services_intro} action={<ButtonLink href="/features" size="sm" variant="secondary">All features</ButtonLink>}><ServiceTiles features={features} /></Section>
      <Section line eyebrow="Workflow" title="From brief to measurable outcomes."><ol className="flex flex-wrap items-center justify-center gap-2.5">{steps.map(([icon, label], i) => <Fragment key={label}>{i > 0 && <li aria-hidden="true" className="h-px w-[30px] bg-brand" />}<li className="card grid min-w-[145px] justify-items-center gap-2.5 p-4! text-center"><TileIcon name={icon} />{label}</li></Fragment>)}</ol></Section>
      <Section line eyebrow="Your business, your way" title="Designed around your industry." action={<ButtonLink href="/industry-solutions" size="sm" variant="secondary">All industries</ButtonLink>}><ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">{industries.slice(0, 8).map((i) => <li key={i.slug}><Link href={industryPath(i.slug)} className="card block h-full"><span className="text-[19px] font-bold tracking-[-0.025em]">{i.name}</span><span className="mt-2 block text-muted">{i.headline}.</span></Link></li>)}</ul></Section>
      <Section line title="A plan that grows with you." intro={<>All prices exclude GST. <Link href="/plan-comparison" className="text-link">Compare every limit</Link>.</>}><PricingPlans plans={plans} features={features} compact /></Section>
      <CallToAction />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "SoftwareApplication", name, applicationCategory: "BusinessApplication", operatingSystem: "Web" }} />
    </>
  );
}
