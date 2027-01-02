import { calendarFile, whereFor } from "@/lib/appointments";
import { env } from "@/lib/env";
import { getVisit } from "../../../book/[token]/data";
/** The appointment as a file for the customer's own calendar. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params; const v = await getVisit(token); if (!v?.can_cancel) return new Response(null, { status: 404 });
  return new Response(calendarFile({ ...v, where: whereFor(v.place_kind, v.place), url: `${env().NEXT_PUBLIC_SITE_URL}/visit/${token}` }), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="appointment.ics"', "cache-control": "no-store" } });
}
