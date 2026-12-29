import { errorMessage } from "@/lib/errors";
import { toIndia } from "@/lib/calendar";
import { CONSENT, fromPaise, label, SOURCES, toCsv } from "@/lib/leads";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
const text = (message: string, status: number) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
type Row = Record<"name" | "phone" | "email" | "city" | "interest" | "brand" | "stage" | "lost_reason" | "source" | "campaign" | "ad_set" | "ad" | "consent" | "created_at", string> & { assigned_to: string | null; value_minor: number | null; last_contact_at: string | null; follow_up_at: string | null };
/** Every lead the caller can see, as CSV. The database checks the export permission and records the download. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams; const brand = q.get("brand"); if (!(await getUser()) || (brand && !UUID.test(brand))) return text("Not found", 404);
  const db = await userClient(); const { data: t } = await db.from("tenants").select("id, slug").eq("slug", q.get("workspace") ?? "").maybeSingle(); if (!t) return text("Not found", 404);
  const { data, error } = await db.rpc("export_leads", { p_tenant: t.id, p_brand: brand as string }); if (error) return text(errorMessage(error), 403);
  const when = (v: string | null) => (v ? toIndia(v).replace("T", " ") : "");
  const rows = (data as unknown as Row[]).map((l) => [l.name, l.phone, l.email, l.city, l.interest, fromPaise(l.value_minor), l.brand, l.stage, l.lost_reason, l.assigned_to, label(SOURCES, l.source), l.campaign, l.ad_set, l.ad, label(CONSENT, l.consent), when(l.last_contact_at), when(l.follow_up_at), when(l.created_at)]);
  const csv = toCsv([["Name", "Phone", "Email", "City", "Interested in", "Value in rupees", "Brand", "Stage", "Reason lost", "Owner", "Came from", "Campaign", "Ad set", "Advertisement", "Consent", "Last contacted", "Next follow-up", "Arrived"], ...rows]);
  // Sent in pieces: a whole response over 4.5 MB is refused by the host.
  return new Response(new Blob([csv]).stream(), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="leads-${toIndia(new Date()).slice(0, 10)}.csv"` } });
}
