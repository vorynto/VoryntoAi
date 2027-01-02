import Link from "next/link";
import { AddonCards } from "@/components/site/addons";
import { CallToAction, PageIntro } from "@/components/site/bits";
import { getCatalog } from "@/lib/catalog";
export const metadata = { title: "Add-ons", description: "Extra seats, credits and services for any plan.", alternates: { canonical: "/add-ons" } };
export default async function Addons() {
  const { addons, features } = await getCatalog();
  return (<><PageIntro eyebrow="Pricing" title="Add-ons"><p>Need more of one thing? Add it to any plan from your workspace. Prices exclude GST.</p></PageIntro>
    <div className="wrap">{addons.length ? <AddonCards addons={addons} features={features} action={(_, sold) => sold ? <Link href="/app" className="font-semibold text-link">Buy from your workspace</Link> : <span className="text-muted">On sale when the service is released.</span>} /> : <p className="card text-muted">Add-ons will be published here soon. <Link href="/contact" className="text-link underline">Ask us</Link> about extra capacity.</p>}</div><CallToAction /></>);
}
