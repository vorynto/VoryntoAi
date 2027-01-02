import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { consentText } from "@/app/f/[token]/data";
import { Enquiry } from "@/app/f/[token]/enquiry";
import { LandingPage } from "@/components/landing-page";
import { Notice } from "@/components/ui";
import { getPage } from "./data";
import { Track } from "./track";
type P = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const photo = (slug: string) => (id: string, width: number) => `/p/${slug}/image/${id}?w=${width}`;
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params; const p = await getPage(slug); if (!p?.live) return { title: { absolute: p ? "Page not available" : "Page not found" }, robots: { index: false } };
  const c = p.content; const title = c.title || `${c.sections[0]!.heading} | ${p.brand}`; const description = c.description || c.sections[0]!.text.slice(0, 160) || undefined; const cover = c.sections.find((s) => s.type === "hero" && s.image)?.image;
  return { title: { absolute: title }, description: description ?? null, robots: { index: c.index }, alternates: { canonical: `/p/${slug}` }, openGraph: { title, description, siteName: p.brand, type: "website", url: `/p/${slug}`, images: cover ? [photo(slug)(cover, 1200)] : [] } };
}
/** A customer's published page. It carries their brand, not ours. */
export default async function PublicLandingPage({ params, searchParams }: P) {
  const { slug } = await params; const p = await getPage(slug); if (!p) notFound();
  if (!p.live) return <main className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="text-3xl">This page isn’t available right now</h1><p className="mt-2 text-muted">Please contact the business directly.</p></div></main>;
  const q = await searchParams; const utm = Object.fromEntries(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].flatMap((k) => { const v = q[k]; return typeof v === "string" && v ? [[k, v.slice(0, 120)]] : []; })); const f = p.form;
  return (
    <div className="grid min-h-dvh"><LandingPage content={p.content} brand={{ name: p.brand, company: p.company, color: p.color, logo: p.logo }} picture={photo(slug)} report={`/p/${slug}/report`}
      form={f?.open ? <Enquiry token={f.token} page={slug} variant={p.variant} options={f.options} consent={consentText(f)} utm={utm} /> : <Notice title="This form is closed">It isn’t taking enquiries at the moment. Please contact {p.brand} directly.</Notice>} /><Track slug={slug} test={p.variant && p.test?.id} variant={p.variant} /></div>
  );
}
