/* eslint-disable @next/next/no-img-element -- pictures are already resized */
import type { Metadata } from "next";
import { ArticleBody } from "@/components/article";
import { CallToAction, PageIntro } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { LEGAL } from "@/lib/content/addresses";
import { toPairs } from "@/lib/content/words";
import { getDoc, getLegalVersion, getWords, moved } from "@/lib/site";
/* The legal pages, pages made in Super Admin, and old addresses that lead somewhere else. Built-in pages always win. */
type P = { params: Promise<{ path: string[] }> };
const legalKey = (path: string[]) => (path.length === 1 ? Object.keys(LEGAL).find((k) => LEGAL[k] === path[0]) : undefined);
const find = async (path: string[]) => (path.length === 1 ? getDoc("page", path[0]!) : null);
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { path } = await params, key = legalKey(path), alternates = { canonical: `/${path[0]}` }; if (key) return { title: (await getWords(`legal-${key}`)).title, alternates };
  const d = await find(path); return d ? { title: d.text.seo_title || d.text.title, description: d.text.seo_description || d.text.summary, alternates } : {};
}
async function Legal({ doc }: { doc: string }) {
  const d = await getWords(`legal-${doc}`), version = await getLegalVersion(doc);
  return (<><PageIntro eyebrow="Legal" title={d.title!} /><div className="wrap"><div className="card max-w-3xl space-y-7">{d.approved ? <p className="text-sm text-muted">Version {version}</p> : <Notice tone="warn" title={`Draft, version ${version}`}>This text is awaiting legal review and is not final.</Notice>}{toPairs(d.body!).map(([h, t]) => <section key={h}><h2 className="text-[21px]">{h}</h2><p className="mt-2 whitespace-pre-line text-muted">{t}</p></section>)}</div></div><CallToAction /></>);
}
export default async function SitePage({ params }: P) {
  const { path } = await params, key = legalKey(path); if (key) return <Legal doc={key} />; const d = await find(path); if (!d) return moved(`/${path.join("/")}`);
  return (<><PageIntro title={d.text.title!}>{d.text.summary}</PageIntro><div className="wrap pb-20">{d.text.cover && <img src={`/images/${d.text.cover}`} alt={d.text.cover_alt ?? ""} className="mb-10 w-full max-w-3xl rounded-[15px]" />}<div className="max-w-2xl"><ArticleBody body={d.text.body ?? ""} /></div></div></>);
}
