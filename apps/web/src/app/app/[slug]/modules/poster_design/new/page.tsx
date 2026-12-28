import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { Brief } from "../brief";
export const metadata = { title: "New poster" };
export default async function NewPoster({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.feature("module.poster_design")?.has_access || !w.can("creative.edit")) notFound();
  return <><PageHeader title="New poster" /><Brief w={w} /></>;
}
