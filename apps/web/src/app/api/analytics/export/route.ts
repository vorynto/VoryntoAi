import { indiaDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { toCsv } from "@/lib/leads";
import { period, reportRows, type Report } from "@/lib/report";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
const text = (message: string, status: number) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
/** The marketing report as CSV. The database checks the export permission and records the download. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams; const brand = q.get("brand"); if (!(await getUser()) || (brand && !UUID.test(brand))) return text("Not found", 404);
  const p = period(q.get("from"), q.get("to"), indiaDay(new Date())); if (p.wrong) return text("Those dates can’t be used.", 400);
  const db = await userClient(); const { data: t } = await db.from("tenants").select("id, name").eq("slug", q.get("workspace") ?? "").maybeSingle(); if (!t) return text("Not found", 404);
  const b = brand ? (await db.from("brands").select("name").eq("id", brand).eq("tenant_id", t.id).maybeSingle()).data : { name: "All brands" }; if (!b) return text("Not found", 404);
  const { data, error } = await db.rpc("export_marketing_report", { p_tenant: t.id, p_from: p.from, p_to: p.to, p_brand: brand as string }); if (error) return text(errorMessage(error), 403);
  return new Response(toCsv(reportRows(data as unknown as Report, { company: t.name, brand: b.name })), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="report-${p.from}-to-${p.to}.csv"` } });
}
