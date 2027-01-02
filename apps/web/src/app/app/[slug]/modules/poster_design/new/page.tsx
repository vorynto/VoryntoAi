import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { asBrief, ideaFrom } from "@/lib/playbook";
import { getWorkspace } from "@/lib/session";
import { Brief } from "../brief";
export const metadata = { title: "New poster" };
export default async function NewPoster({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ idea?: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.feature("module.poster_design")?.has_access || !w.can("creative.edit")) notFound();
  const idea = await ideaFrom(w.db, (await searchParams).idea, ["content", "creative", "campaign"]);
  return <><PageHeader title="New poster" /><Brief w={w} idea={idea && { name: idea.title.slice(0, 80), message: asBrief(idea) }} /></>;
}
