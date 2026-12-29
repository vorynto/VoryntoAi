import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Notice } from "@/components/ui";
import { consentText, getForm } from "./data";
import { Enquiry } from "./enquiry";
type P = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const f = await getForm((await params).token); return { title: { absolute: f ? `${f.title} | ${f.brand}` : "Form not found" }, robots: { index: false } }; }
/** A customer's own enquiry page. It carries their brand, not ours. */
export default async function PublicForm({ params, searchParams }: P) {
  const { token } = await params; const f = await getForm(token); if (!f) notFound(); const q = await searchParams;
  const utm = Object.fromEntries(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].flatMap((k) => { const v = q[k]; return typeof v === "string" && v ? [[k, v.slice(0, 120)]] : []; }));
  const site = /^https?:\/\//.test(f.website ?? "") ? f.website! : null;
  return (
    <main className="mx-auto w-full max-w-lg px-5 py-10 sm:py-16"><div className="mb-6 h-1.5 w-16 rounded-full bg-brand" style={/^#[0-9a-f]{6}$/i.test(f.color ?? "") ? { background: f.color! } : undefined} />
      <p className="font-semibold break-words">{f.brand}</p><h1 className="mt-2 text-3xl break-words">{f.title}</h1>{f.open && f.intro && <p className="mt-3 break-words whitespace-pre-line text-muted">{f.intro}</p>}
      <div className="mt-8">{f.open ? <Enquiry token={token} options={f.options} consent={consentText(f)} utm={utm} /> : <Notice title="This form is closed">It isn’t taking enquiries at the moment. Please contact {f.brand} directly.{site && <> <a href={site} rel="noreferrer noopener" className="font-semibold underline">Visit their website</a></>}</Notice>}</div>
    </main>
  );
}
