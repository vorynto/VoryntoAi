import Link from "next/link";
import { TileIcon } from "@/components/icon";
import { CallToAction, PageIntro } from "@/components/site/bits";
import { industryPath } from "@/lib/content/addresses";
import { industries } from "@/lib/content/industries";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("industry-solutions", "/industry-solutions");
export default async function Industries() {
  const t = await getWords("industry-solutions");
  return (<><PageIntro title={t.title!} eyebrow="Solutions"><p>{t.intro}</p></PageIntro>
    <div className="wrap"><ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{industries.map((i) => <li key={i.slug}><Link href={industryPath(i.slug)} className="card block h-full"><TileIcon name="social" /><h2 className="mt-3 text-[19px]">{i.name}</h2><p className="mt-2 text-muted">{i.headline}.</p></Link></li>)}</ul></div><CallToAction /></>);
}
