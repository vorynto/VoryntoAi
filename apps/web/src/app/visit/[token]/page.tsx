import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Notice, TextField } from "@/components/ui";
import { whenLong, whereFor } from "@/lib/appointments";
import { isDay } from "@/lib/calendar";
import { changeVisit } from "../../book/[token]/action";
import { getBooking, getVisit } from "../../book/[token]/data";
import { Frame, Times } from "../../book/[token]/parts";
type P = { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; move?: string; moved?: string; from?: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const v = await getVisit((await params).token); return { title: { absolute: v ? `${v.title} | ${v.brand}` : "Appointment not found" }, robots: { index: false }, referrer: "no-referrer" }; }
/** A customer's own appointment. Its address is the only key, so it says nothing about who they are. */
export default async function Visit({ params, searchParams }: P) {
  const { token } = await params, q = await searchParams; const v = await getVisit(token); if (!v) notFound(); const here = `/visit/${token}`;
  const g = q.move && v.page ? await getBooking(v.page, isDay(q.from) ? q.from : null, token) : null; const hidden = <input type="hidden" name="visit" value={token} />;
  if (g?.open) return (
    <Frame brand={v.brand} color={v.color} title="Choose another time"><p className="mt-3 text-muted">{v.title} is now on {whenLong(v.starts_at)}.</p>
      {g.from ? <ActionForm action={changeVisit} className="mt-8 space-y-6">{hidden}<input type="hidden" name="move" value="1" /><Times key={g.from} g={g} link={(from) => `${here}?move=1&from=${from}`} /><Submit size="lg" className="w-full">Move to this time</Submit></ActionForm> : <div className="mt-8"><Notice>There’s nothing else free in the coming weeks.</Notice></div>}
      <p className="mt-6"><Link href={here} className="text-sm font-semibold text-link">Keep the time I have</Link></p></Frame>
  );
  const over = v.status === "booked" && !v.can_cancel;
  return (
    <Frame brand={v.brand} color={v.color} title={v.status === "cancelled" ? "This appointment is cancelled" : over || v.status !== "booked" ? v.title : q.new ? "You’re booked" : q.moved ? "Your new time is set" : "Your appointment"}>
      <dl className={`mt-6 space-y-4 rounded-xl border bg-surface p-5 ${v.status === "cancelled" ? "text-muted" : ""}`}><div><dt className="text-sm text-muted">What</dt><dd className="font-medium break-words">{v.title}</dd></div><div><dt className="text-sm text-muted">When</dt><dd className="font-medium">{whenLong(v.starts_at)}</dd></div><div><dt className="text-sm text-muted">Where</dt><dd className="font-medium break-words">{whereFor(v.place_kind, v.place)}</dd></div></dl>
      {v.can_cancel ? <><p className="mt-5 text-sm text-muted">{v.email && q.new ? "We’ll email you these details. " : ""}Keep this page’s link. You can move or cancel with it until the appointment starts.</p>
        <div className="mt-5 flex flex-wrap gap-3"><a href={`${here}/calendar`} className="text-sm font-semibold text-link">Add to my calendar</a></div>
        <div className="mt-6 flex flex-wrap gap-3 border-t pt-6">{v.page && <ButtonLink variant="secondary" href={`${here}?move=1`}>Choose another time</ButtonLink>}</div>
        <details className="mt-4"><summary className="text-sm font-semibold text-danger">Cancel this appointment</summary><ActionForm action={changeVisit} className="mt-4 space-y-4">{hidden}<TextField label="Reason (optional)" name="reason" maxLength={300} /><Submit variant="danger">Cancel it</Submit></ActionForm></details></>
        : v.status === "cancelled" ? <p className="mt-5 text-sm text-muted">{v.cancelled_by === "team" ? `${v.brand} cancelled it. Contact them if you’d like another time.` : "You cancelled it. Contact them if you’d like another time."}</p> : <p className="mt-5 text-sm text-muted">This appointment has started or is over.</p>}
    </Frame>
  );
}
