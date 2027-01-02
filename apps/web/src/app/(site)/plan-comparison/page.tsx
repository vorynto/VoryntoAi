import { CallToAction, PageIntro } from "@/components/site/bits";
import { Compare } from "@/components/site/compare";
import { ButtonLink } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { title: "Plan comparison", description: "Every service, quota and limit in each plan, side by side.", alternates: { canonical: "/plan-comparison" } };
export default async function Comparison() {
  const { plans, features } = await getCatalog();
  return (<><PageIntro eyebrow="Pricing" title="Plan comparison"><p>Every service, quota and limit, side by side.</p></PageIntro>
    <div className="wrap">{plans.length ? <Compare plans={plans} features={features} groups={[["Workspace", "workspace"], ["Services", "module"], ["Monthly quotas and accounts", "usage"], ["Extras", "capability"]]} /> : <p className="card text-muted">Plans will be published here soon.</p>}<ButtonLink href="/pricing" className="mt-6" variant="secondary">See prices</ButtonLink></div><CallToAction /></>);
}
