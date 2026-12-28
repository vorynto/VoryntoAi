import { AuditTable } from "@/components/audit-table";
import { PageHeader, Panel } from "@/components/ui";
import { requireStaff } from "@/lib/session";
export const metadata = { title: "Audit log" };
export default async function Audit({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { db } = await requireStaff("audit.view"); const before = Number((await searchParams).before); let q = db.from("audit_logs").select("*").order("id", { ascending: false }).limit(50); if (before > 0) q = q.lt("id", before);
  const { data } = await q; const ids = [...new Set((data ?? []).flatMap((r) => r.actor_user_id ?? []))]; const { data: people } = ids.length ? await db.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
  return <><PageHeader title="Audit log" description="Every company and platform. Entries can’t be edited or deleted." /><Panel><AuditTable rows={(data ?? []).map((r) => ({ ...r, actor_type: r.actor_type === "platform_staff" ? "user" : r.actor_type }))} people={people ?? []} path="/admin/audit" /></Panel></>;
}
