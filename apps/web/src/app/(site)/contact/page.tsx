import { PageIntro } from "@/components/site/bits";
import { getWords } from "@/lib/site";
import { LeadForm } from "../lead-form";
export const metadata = { title: "Contact", alternates: { canonical: "/contact" } };
export default async function Contact() {
  const t = await getWords("contact");
  return <><PageIntro eyebrow="Contact" title={t.title!}><p>{t.intro}</p></PageIntro><div className="wrap grid items-start gap-4 pb-20 lg:grid-cols-[600px_1fr]"><LeadForm kind="contact" />{t.details && <p className="card whitespace-pre-line">{t.details}</p>}</div></>;
}
