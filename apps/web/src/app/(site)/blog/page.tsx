/* eslint-disable @next/next/no-img-element -- pictures are already resized */
import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/site/bits";
import { cx } from "@/components/ui";
import { date } from "@/lib/format";
import { getSite } from "@/lib/site";
type P = { searchParams: Promise<{ category?: string | string[]; page?: string }> };
const SIZE = 12;
const read = async (p: P["searchParams"]) => { const q = await p; return { category: typeof q.category === "string" ? q.category : "", page: Math.min(500, Math.max(1, Math.floor(Number(q.page)) || 1)) }; };
export async function generateMetadata({ searchParams }: P): Promise<Metadata> { const { category, page } = await read(searchParams); return { title: "Blog", description: "Practical guides on marketing a business in India.", alternates: { canonical: "/blog" }, ...((category || page > 1) && { robots: { index: false, follow: true } }) }; }
export default async function Blog({ searchParams }: P) {
  const { category, page } = await read(searchParams), { posts } = await getSite(); const categories = [...new Set(posts.map((p) => p.category).filter(Boolean))].sort(), found = posts.filter((p) => !category || p.category === category), shown = found.slice((page - 1) * SIZE, page * SIZE);
  const to = (c: string, n = 1) => { const q = new URLSearchParams({ ...(c && { category: c }), ...(n > 1 && { page: String(n) }) }).toString(); return `/blog${q && `?${q}`}`; };
  return (<><PageIntro eyebrow="Blog" title="Blog">Practical guides on marketing a business in India.</PageIntro><div className="wrap pb-20">
    {categories.length > 1 && <nav aria-label="Categories" className="mb-10 flex flex-wrap gap-2">{["", ...categories].map((c) => <Link key={c} href={to(c)} aria-current={c === category ? "page" : undefined} className={cx("rounded-lg border px-3.5 py-2 text-sm font-medium", c === category ? "border-brand bg-tint text-link" : "bg-surface hover:border-brand")}>{c || "Everything"}</Link>)}</nav>}
    {shown.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((p) => <li key={p.slug}><Link href={`/blog/${p.slug}`} className="card group block h-full">{p.cover && <img src={`/images/${p.cover}`} alt="" loading="lazy" className="mb-4 aspect-[16/9] w-full rounded-[10px] object-cover" />}<h2 className="text-[21px] break-words group-hover:text-link">{p.title}</h2>{p.summary && <p className="mt-2 text-muted">{p.summary}</p>}<p className="mt-3 text-sm text-muted">{[p.category, p.published_at ? date(p.published_at) : "Not published yet"].filter(Boolean).join(", ")}</p></Link></li>)}</ul> : <p className="card text-muted">There’s nothing here yet.</p>}
    {found.length > SIZE && <nav aria-label="Pages" className="mt-12 flex justify-between border-t pt-6 font-semibold">{page > 1 ? <Link href={to(category, page - 1)} className="text-link">Newer</Link> : <span />}{page * SIZE < found.length && <Link href={to(category, page + 1)} className="text-link">Older</Link>}</nav>}</div></>);
}
