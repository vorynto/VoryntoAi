import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { PageHeader } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { deleteEntry } from "../actions";
import { EntryForm } from "../entry-form";
export const metadata = { title: "Calendar" };
export default async function Entry({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const { data: e, error } = await w.db.from("calendar_entries").select("id, kind, title, notes, brand_id, from_day, to_day").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!e) notFound();
  return <div className="max-w-2xl"><Link href={`/app/${slug}/calendar?month=${e.from_day.slice(0, 7)}`} className="text-sm font-semibold text-link">Calendar</Link>
    <div className="mt-2"><PageHeader title={e.title} action={w.can("tasks.edit") && <ActionForm action={deleteEntry} confirm="Delete this from the calendar?"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="entry" value={e.id} /><Submit variant="danger" size="sm">Delete</Submit></ActionForm>} /></div><EntryForm w={w} entry={e} /></div>;
}
