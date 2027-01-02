import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { addDays } from "@/lib/report";
import { getWorkspace } from "@/lib/session";
import { StrategyForm } from "../strategy-form";
export const metadata = { title: "New strategy" };
export default async function NewStrategy({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.can("tasks.edit")) notFound(); const today = indiaDay(new Date());
  return <div className="max-w-3xl"><PageHeader title="New strategy" description="Nothing is published or spent. This is the plan your team works from." /><StrategyForm w={w} from={today} to={addDays(today, 89)} /></div>;
}
