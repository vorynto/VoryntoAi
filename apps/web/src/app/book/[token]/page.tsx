import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { HumanCheck } from "@/components/human-check";
import { Field, Notice, TextField } from "@/components/ui";
import { whereFor } from "@/lib/appointments";
import { isDay } from "@/lib/calendar";
import { book } from "./action";
import { consentText, getBooking } from "./data";
import { Frame, Times } from "./parts";
type P = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const load = async ({ params, searchParams }: P) => { const from = (await searchParams).from; return getBooking((await params).token, isDay(from) ? from : null, null); };
export async function generateMetadata(p: P): Promise<Metadata> { const g = await load(p); return { title: { absolute: g ? `${g.title} | ${g.brand}` : "Page not found" }, robots: { index: false } }; }
/** Where a customer chooses a time with a company. */
export default async function Book(p: P) {
  const g = await load(p); if (!g) notFound(); const { token } = await p.params, q = await p.searchParams;
  const utm = UTM.flatMap((k) => { const v = q[k]; return typeof v === "string" && v ? [[k, v.slice(0, 120)] as const] : []; }); const site = /^https?:\/\//.test(g.website ?? "") ? g.website! : null;
  const direct = <>Please contact {g.brand} directly.{site && <> <a href={site} rel="noreferrer noopener" className="font-semibold underline">Visit their website</a></>}</>;
  return (
    <Frame brand={g.brand} color={g.color} title={g.title}><p className="mt-3 break-words text-muted">{g.minutes} minutes. {whereFor(g.place_kind, g.place)}</p>{g.open && g.intro && <p className="mt-3 break-words whitespace-pre-line">{g.intro}</p>}
      <div className="mt-8">{!g.open ? <Notice title="Booking is closed">It isn’t possible to book here at the moment. {direct}</Notice> : !g.from ? <Notice title="Every time is taken">There’s nothing free in the coming weeks. {direct}</Notice> : (
        <ActionForm action={book} className="space-y-8"><input type="hidden" name="token" value={token} />{utm.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<div className="hidden" aria-hidden="true"><input name="website_url" tabIndex={-1} autoComplete="off" /></div>
          <section aria-label="Choose a time"><h2 className="mb-4 text-xl">Choose a time</h2><Times key={g.from} g={g} link={(from) => `/book/${token}?${new URLSearchParams([["from", from], ...utm.map(([k, v]) => [k, v])])}`} /></section>
          <section aria-label="Your details" className="space-y-5"><h2 className="text-xl">Your details</h2><TextField label="Your name" name="name" required maxLength={120} autoComplete="name" /><TextField label="Phone" name="phone" type="tel" required maxLength={30} autoComplete="tel" /><TextField label="Email (optional)" name="email" type="email" maxLength={254} autoComplete="email" hint="We’ll email you the details and a reminder." />
            <Field label="Anything we should know? (optional)" htmlFor="note"><textarea id="note" name="note" rows={3} maxLength={1000} className="field" /></Field><label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0" />{consentText(g)}</label><HumanCheck /><Submit size="lg" className="w-full" pendingLabel="Booking…">Book this time</Submit></section>
        </ActionForm>)}</div>
    </Frame>
  );
}
