import { PageIntro } from "@/components/site/bits";
import { LeadForm } from "../lead-form";
export const metadata = { title: "Enterprise sales", description: "Custom limits, more brands and help moving in.", alternates: { canonical: "/enterprise-sales" } };
export default function Enterprise() { return <><PageIntro eyebrow="Enterprise" title="Tell us what your company needs"><p>Share team size, number of brands and the modules you care about. We’ll reply with a proposal.</p></PageIntro><div className="wrap pb-20"><LeadForm kind="enterprise" /></div></>; }
