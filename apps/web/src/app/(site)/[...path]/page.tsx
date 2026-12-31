/* eslint-disable @next/next/no-img-element -- pictures are already resized */
import type { Metadata } from "next";
import { ArticleBody } from "@/components/article";
import { PageIntro } from "@/components/site/bits";
import { getDoc, moved } from "@/lib/site";
/* Pages made in Super Admin, and old addresses that lead somewhere else. Built-in pages have their own files and always win. */
type P = { params: Promise<{ path: string[] }> };
const find = async (path: string[]) => (path.length === 1 ? getDoc("page", path[0]!) : null);
export async function generateMetadata({ params }: P): Promise<Metadata> { const { path } = await params, d = await find(path); return d ? { title: d.text.seo_title || d.text.title, description: d.text.seo_description || d.text.summary, alternates: { canonical: `/${path[0]}` } } : {}; }
export default async function SitePage({ params }: P) {
  const { path } = await params, d = await find(path); if (!d) return moved(`/${path.join("/")}`);
  return (<><PageIntro title={d.text.title!}>{d.text.summary}</PageIntro><div className="wrap pt-4 pb-20">{d.text.cover && <img src={`/images/${d.text.cover}`} alt={d.text.cover_alt ?? ""} className="mb-10 w-full max-w-3xl rounded-xl" />}<div className="max-w-2xl"><ArticleBody body={d.text.body ?? ""} /></div></div></>);
}
