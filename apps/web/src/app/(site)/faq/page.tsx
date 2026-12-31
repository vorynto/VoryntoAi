import { CallToAction, Faqs, JsonLd, PageIntro, Section, faqSchema } from "@/components/site/bits";
import { toPairs } from "@/lib/content/words";
import { getWords } from "@/lib/site";
export const metadata = { title: "Frequently asked questions", alternates: { canonical: "/faq" } };
export default async function Faq() { const faqs = toPairs((await getWords("faq")).items!); return <><PageIntro title="Frequently asked questions" /><Section className="pt-8!"><Faqs items={faqs} /></Section><CallToAction /><JsonLd data={faqSchema(faqs)} /></>; }
