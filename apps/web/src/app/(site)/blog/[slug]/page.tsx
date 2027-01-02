/* eslint-disable @next/next/no-img-element -- pictures are already resized */
import type { Metadata } from "next";
import Link from "next/link";
import { ArticleBody } from "@/components/article";
import { JsonLd } from "@/components/site/bits";
import { date } from "@/lib/format";
import { getDoc, getSite, moved } from "@/lib/site";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params, d = await getDoc("post", slug); if (!d) return {}; const t = d.text, title = t.seo_title || t.title, description = t.seo_description || t.summary;
  return { title, description, alternates: { canonical: `/blog/${slug}` }, openGraph: { type: "article", title, description, publishedTime: d.published_at ?? undefined, ...(t.cover && { images: [{ url: `/images/${t.cover}`, alt: t.cover_alt }] }) } };
}
export default async function BlogPost({ params }: P) {
  const { slug } = await params, d = await getDoc("post", slug); if (!d) return moved(`/blog/${slug}`); const t = d.text, site = process.env.NEXT_PUBLIC_SITE_URL, { posts } = await getSite();
  const more = posts.filter((p) => p.slug !== slug).sort((a, b) => Number(b.category === (t.category ?? "")) - Number(a.category === (t.category ?? ""))).slice(0, 3);
  return (<article className="wrap pt-14 pb-20 sm:pt-20"><div className="mx-auto max-w-2xl"><p className="text-sm text-muted">{t.category && <Link href={`/blog?category=${encodeURIComponent(t.category)}`} className="font-semibold text-link">{t.category}</Link>}</p>
    <h1 className="mt-3 text-4xl break-words sm:text-5xl">{t.title}</h1>{t.summary && <p className="mt-5 text-lg text-muted">{t.summary}</p>}<p className="mt-5 text-sm text-muted">{[t.author && `By ${t.author}`, d.published_at ? date(d.published_at) : "Not published yet", d.published_at && d.updated_at && date(d.updated_at) !== date(d.published_at) && `changed ${date(d.updated_at)}`].filter(Boolean).join(", ")}</p>
    {t.cover && <img src={`/images/${t.cover}`} alt={t.cover_alt ?? ""} className="mt-8 w-full rounded-[15px]" />}<div className="mt-8"><ArticleBody body={t.body ?? ""} /></div>
    {more.length > 0 && <section className="mt-14 border-t pt-8"><h2 className="text-xl">Read next</h2><ul className="mt-3 space-y-2">{more.map((p) => <li key={p.slug}><Link href={`/blog/${p.slug}`} className="text-link">{p.title}</Link></li>)}</ul></section>}<p className="mt-10"><Link href="/blog" className="font-semibold text-link">All posts</Link></p></div>
    {d.published_at && <JsonLd data={{ "@context": "https://schema.org", "@type": "BlogPosting", headline: t.title, description: t.summary, datePublished: d.published_at, dateModified: d.updated_at, mainEntityOfPage: `${site}/blog/${slug}`, ...(t.cover && { image: `${site}/images/${t.cover}` }), author: t.author ? { "@type": "Person", name: t.author } : { "@type": "Organization", name: "Vorynto Pvt. Ltd." }, publisher: { "@type": "Organization", name: "Vorynto Pvt. Ltd." } }} />}</article>);
}
