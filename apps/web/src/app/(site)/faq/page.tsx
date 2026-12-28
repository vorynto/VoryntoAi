import { CallToAction, Faqs, JsonLd, PageIntro, Section, faqSchema } from "@/components/site/bits";
import { faqs } from "@/lib/content/site";
export const metadata = { title: "Frequently asked questions", alternates: { canonical: "/faq" } };
export default function Faq() { return <><PageIntro title="Frequently asked questions" /><Section className="pt-8!"><Faqs items={faqs} /></Section><CallToAction /><JsonLd data={faqSchema(faqs)} /></>; }
