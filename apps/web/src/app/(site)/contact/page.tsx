import { PageIntro } from "@/components/site/bits";
import { getWords } from "@/lib/site";
import { LeadForm } from "../lead-form";
export const metadata = { title: "Contact", alternates: { canonical: "/contact" } };
export default async function Contact({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const e = (await searchParams).topic === "enterprise", t = await getWords("contact");
  return <><PageIntro title={e ? "Tell us what your company needs" : t.title!}><p>{e ? "Share team size, number of brands and the modules you care about. We’ll reply with a proposal." : t.intro}</p></PageIntro><div className="wrap grid gap-10 pt-6 pb-20 lg:grid-cols-[1.6fr_1fr]"><LeadForm kind={e ? "enterprise" : "contact"} />{t.details && <p className="self-start border-t-2 border-brand pt-4 whitespace-pre-line">{t.details}</p>}</div></>;
}
