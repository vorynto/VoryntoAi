import Link from "next/link";
import { AddonCards } from "@/components/site/addons";
import { CallToAction, PageIntro } from "@/components/site/bits";
import { getCatalog } from "@/lib/catalog";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("add-ons", "/add-ons");
export default async function Addons() {
  const { addons, features } = await getCatalog(), t = await getWords("add-ons");
  return (<><PageIntro eyebrow="Pricing" title={t.title!}><p>{t.intro}</p></PageIntro>
    <div className="wrap">{addons.length ? <AddonCards addons={addons} features={features} action={(_, sold) => sold ? <Link href="/app" className="font-semibold text-link">Buy from your workspace</Link> : <span className="text-muted">On sale when the service is released.</span>} /> : <p className="card text-muted">Add-ons will be published here soon. <Link href="/contact" className="text-link underline">Ask us</Link> about extra capacity.</p>}</div><CallToAction /></>);
}
