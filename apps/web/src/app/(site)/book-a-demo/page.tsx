import { PageIntro } from "@/components/site/bits";
import { serviceBySlug } from "@/lib/content/services";
import { LeadForm } from "../lead-form";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("book-a-demo", "/book-a-demo");
export default async function Demo({ searchParams }: { searchParams: Promise<{ interest?: string }> }) {
  const s = serviceBySlug((await searchParams).interest ?? ""), t = await getWords("book-a-demo");
  return <><PageIntro eyebrow="Book a demo" title={t.title!}><p>{t.intro}</p></PageIntro><div className="wrap pb-20"><LeadForm kind="demo" message={s ? `I’m interested in ${s.title}.` : ""} /></div></>;
}
