import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageIntro } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { legal, legalVersion } from "@/lib/content/site";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { slug } = await params; const d = legal[slug]; return d ? { title: d.title, alternates: { canonical: `/legal/${slug}` } } : {}; }
export default async function Legal({ params }: P) {
  const { slug } = await params; const d = Object.hasOwn(legal, slug) ? legal[slug] : undefined; if (!d) notFound();
  return (<><PageIntro title={d.title} /><div className="wrap max-w-3xl! space-y-8 pt-4 pb-20 sm:mx-0 lg:mx-auto"><Notice tone="warn" title={`Draft, version ${legalVersion}`}>This text is awaiting legal review and is not final.</Notice>{d.body.map(([h, t]) => <section key={h}><h2 className="text-xl">{h}</h2><p className="mt-2 text-muted">{t}</p></section>)}</div></>);
}
