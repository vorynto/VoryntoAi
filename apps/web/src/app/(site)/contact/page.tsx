import { PageIntro } from "@/components/site/bits";
import { LeadForm } from "../lead-form";
export const metadata = { title: "Contact", alternates: { canonical: "/contact" } };
export default async function Contact({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const e = (await searchParams).topic === "enterprise";
  return <><PageIntro title={e ? "Tell us what your company needs" : "Talk to us"}><p>{e ? "Share team size, number of brands and the modules you care about. We’ll reply with a proposal." : "Questions about plans, modules or an existing workspace."}</p></PageIntro><div className="wrap pt-6 pb-20"><LeadForm kind={e ? "enterprise" : "contact"} /></div></>;
}
