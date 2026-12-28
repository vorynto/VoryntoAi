import { notFound } from "next/navigation";
import { AuditTable } from "@/components/audit-table";
import { PageHeader, Panel } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
export const metadata = { title: "Activity log" };
export default async function Activity({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ before?: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.can("audit.view")) notFound(); const before = Number((await searchParams).before);
  let q = w.db.from("audit_logs").select("*").eq("tenant_id", w.tenant.id).order("id", { ascending: false }).limit(50); if (before > 0) q = q.lt("id", before);
  const { data } = await q; const ids = [...new Set((data ?? []).flatMap((r) => r.actor_user_id ?? []))];
  const { data: people } = ids.length ? await w.db.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
  return <><PageHeader title="Activity log" description="Who did what, and when. Entries can’t be edited or deleted." /><Panel><AuditTable rows={data ?? []} people={people ?? []} path={`/app/${w.tenant.slug}/activity`} /></Panel></>;
}
