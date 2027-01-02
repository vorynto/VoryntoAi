import { CallToAction, Faqs, JsonLd, PageIntro, faqSchema } from "@/components/site/bits";
import { toPairs } from "@/lib/content/words";
import { getWords } from "@/lib/site";
export const metadata = { title: "Frequently asked questions", alternates: { canonical: "/frequently-asked-questions" } };
export default async function Faq() { const faqs = toPairs((await getWords("faq")).items!); return <><PageIntro eyebrow="Help" title="Frequently asked questions" /><div className="wrap"><Faqs items={faqs} /></div><CallToAction /><JsonLd data={faqSchema(faqs)} /></>; }
