import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { indiaDay, isDay } from "@/lib/calendar";
import { getWorkspace } from "@/lib/session";
import { EntryForm } from "../entry-form";
export const metadata = { title: "Add to calendar" };
export default async function NewEntry({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.can("tasks.edit")) notFound(); const { date } = await searchParams;
  return <div className="max-w-2xl"><Link href={`/app/${w.tenant.slug}/calendar`} className="text-sm font-semibold text-link">Calendar</Link><div className="mt-2"><PageHeader title="Add to calendar" description="Campaigns, events, meetings and deadlines. Posts and tasks appear by themselves." /></div><EntryForm w={w} day={isDay(date) ? date : indiaDay(new Date())} /></div>;
}
