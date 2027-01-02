import { CallToAction, PageIntro } from "@/components/site/bits";
import { Compare } from "@/components/site/compare";
import { ButtonLink } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("plan-comparison", "/plan-comparison");
export default async function Comparison() {
  const { plans, features } = await getCatalog(), t = await getWords("plan-comparison");
  return (<><PageIntro eyebrow="Pricing" title={t.title!}><p>{t.intro}</p></PageIntro>
    <div className="wrap">{plans.length ? <Compare plans={plans} features={features} groups={[["Workspace", "workspace"], ["Services", "module"], ["Monthly quotas and accounts", "usage"], ["Extras", "capability"]]} /> : <p className="card text-muted">Plans will be published here soon.</p>}<ButtonLink href="/pricing" className="mt-6" variant="secondary">See prices</ButtonLink></div><CallToAction /></>);
}
