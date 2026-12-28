import Link from "next/link";
import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { services } from "@/lib/content/services";
export const metadata = { title: "Features", description: "Every module in the platform, with its current release status.", alternates: { canonical: "/features" } };
export default async function Features() {
  const { features } = await getCatalog();
  return (
    <>
      <PageIntro title="Every module, and where it stands today"><p>The workspace, team permissions, billing and usage tracking are live now. AI modules arrive one at a time.</p></PageIntro>
      <Section className="pt-10!">
        <h2 className="text-2xl">Live in every workspace</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-3">{features.filter((f) => f.category === "workspace").map((f) => <li key={f.key} className="rounded-xl border bg-surface p-5"><div className="flex justify-between gap-2"><h3>{f.name}</h3><ReleaseBadge status={f.release_status} /></div><p className="mt-2 text-sm text-muted">{f.description}</p></li>)}</ul>
        <h2 className="mt-14 text-2xl">Marketing modules</h2>
        <ul className="mt-5 divide-y border-y">{services.map((s) => { const f = features.find((x) => x.key === s.feature); return (
          <li key={s.slug}><Link href={`/services/${s.slug}`} className="group grid gap-2 py-5 md:grid-cols-[16rem_1fr_auto] md:gap-6"><span className="font-semibold group-hover:text-link">{s.title}</span><span className="text-muted">{f?.description}</span><span><ReleaseBadge status={f?.release_status ?? "in_development"} /></span></Link></li>); })}</ul>
      </Section>
      <CallToAction />
    </>
  );
}
