import type { Metadata } from "next";
import Link from "next/link";
import { ArticleBody } from "@/components/article";
import { PageIntro } from "@/components/site/bits";
import { date } from "@/lib/format";
import { getHelp } from "@/lib/help";
import { moved } from "@/lib/site";
type P = { params: Promise<{ slug: string }> };
const find = async (p: P["params"]) => { const { slug } = await p; return (await getHelp()).find((a) => a.slug === slug); };
export async function generateMetadata({ params }: P): Promise<Metadata> { const a = await find(params); return a ? { title: a.title, description: a.summary, alternates: { canonical: `/help-center/${a.slug}` } } : {}; }
export default async function HelpArticle({ params }: P) {
  const a = await find(params); if (!a) return moved(`/help-center/${(await params).slug}`); const more = (await getHelp()).filter((x) => x.section === a.section && x.slug !== a.slug).slice(0, 4);
  return (<><PageIntro eyebrow="Help center" title={a.title}>{a.summary}</PageIntro><div className="wrap pb-20"><div className="max-w-2xl"><ArticleBody body={a.body} /><p className="mt-8 text-sm text-muted">Last changed {date(a.updated_at)}</p>
    {more.length > 0 && <section className="mt-10 border-t pt-6"><h2 className="text-xl">Related articles</h2><ul className="mt-3 space-y-2">{more.map((x) => <li key={x.slug}><Link href={`/help-center/${x.slug}`} className="text-link">{x.title}</Link></li>)}</ul></section>}
    <p className="mt-8"><Link href="/help-center" className="font-semibold text-link">All help articles</Link></p></div></div></>);
}
