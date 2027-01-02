import { PageIntro } from "@/components/site/bits";
import { serviceBySlug } from "@/lib/content/services";
import { LeadForm } from "../lead-form";
export const metadata = { title: "Book a demo", alternates: { canonical: "/book-a-demo" } };
export default async function Demo({ searchParams }: { searchParams: Promise<{ interest?: string }> }) {
  const s = serviceBySlug((await searchParams).interest ?? "");
  return <><PageIntro eyebrow="Book a demo" title="See the workspace with your own brand"><p>We’ll show what is live, what is coming, and whether it fits how your team works.</p></PageIntro><div className="wrap pb-20"><LeadForm kind="demo" message={s ? `I’m interested in ${s.title}.` : ""} /></div></>;
}
