import { PageIntro } from "@/components/site/bits";
import { LeadForm } from "../lead-form";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("enterprise-sales", "/enterprise-sales");
export default async function Enterprise() { const t = await getWords("enterprise-sales"); return <><PageIntro eyebrow="Enterprise" title={t.title!}><p>{t.intro}</p></PageIntro><div className="wrap pb-20"><LeadForm kind="enterprise" /></div></>; }
