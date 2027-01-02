import Link from "next/link";
import { notFound } from "next/navigation";
import { CreditNoteDocument } from "@/components/invoice";
import { getWorkspace } from "@/lib/session";
import { PrintButton } from "@/components/print-button";
export const metadata = { title: "Credit note" };
export default async function CreditNotePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await w.db.from("credit_notes").select("*").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!data) notFound();
  return <><div className="mb-5 flex items-center justify-between print:hidden"><Link href={`/app/${slug}/billing`} className="text-sm font-semibold text-link">Billing</Link><PrintButton /></div><CreditNoteDocument note={data} /></>;
}
