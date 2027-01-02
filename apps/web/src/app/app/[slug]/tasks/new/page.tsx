import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { PageHeader, Panel } from "@/components/ui";
import { ideaFrom } from "@/lib/playbook";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { saveTask } from "../actions";
import { activeBrands, getTeam } from "../data";
import { TaskFields } from "../fields";
export const metadata = { title: "New task" };
export default async function NewTask({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lead?: string; idea?: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.can("tasks.edit")) notFound(); const { lead: wanted, idea } = await searchParams; const slug = w.tenant.slug;
  const { data: lead } = wanted && UUID.test(wanted) ? await w.db.from("leads").select("id, name").eq("id", wanted).eq("tenant_id", w.tenant.id).maybeSingle() : { data: null };
  const [brands, team, start] = await Promise.all([activeBrands(w), getTeam(w), ideaFrom(w.db, idea, ["strategy", "campaign", "content", "measure"])]);
  return (<><Link href={`/app/${slug}/tasks`} className="text-sm font-semibold text-link">Tasks</Link><div className="mt-2"><PageHeader title="New task" description={lead && `For ${lead.name}`} /></div>
    <Panel><ActionForm action={saveTask} className="max-w-2xl"><input type="hidden" name="slug" value={slug} />{lead && <input type="hidden" name="lead" value={lead.id} />}<TaskFields brands={brands} people={team.options} locked={Boolean(lead)} v={{ title: start?.title ?? "", details: start?.body ?? "", brand_id: null, priority: "normal", due_day: null, repeats: "none", assigned_to: w.user.id }} /><div className="mt-5"><Submit>Add task</Submit></div></ActionForm></Panel></>);
}
