import type { Metadata } from "next";
import { PageIntro } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { legal } from "@/lib/content/site";
import { toPairs } from "@/lib/content/words";
import { getLegalVersion, getWords, moved } from "@/lib/site";
type P = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (Object.hasOwn(legal, slug) ? getWords(`legal-${slug}`) : null);
export async function generateMetadata({ params }: P): Promise<Metadata> { const { slug } = await params; const d = await find(slug); return d ? { title: d.title, alternates: { canonical: `/legal/${slug}` } } : {}; }
export default async function Legal({ params }: P) {
  const { slug } = await params; const d = await find(slug); if (!d) return moved(`/legal/${slug}`); const version = await getLegalVersion(slug);
  return (<><PageIntro title={d.title!} /><div className="wrap max-w-3xl! space-y-8 pt-4 pb-20 sm:mx-0 lg:mx-auto">{d.approved ? <p className="text-sm text-muted">Version {version}</p> : <Notice tone="warn" title={`Draft, version ${version}`}>This text is awaiting legal review and is not final.</Notice>}{toPairs(d.body!).map(([h, t]) => <section key={h}><h2 className="text-xl">{h}</h2><p className="mt-2 whitespace-pre-line text-muted">{t}</p></section>)}</div></>);
}
