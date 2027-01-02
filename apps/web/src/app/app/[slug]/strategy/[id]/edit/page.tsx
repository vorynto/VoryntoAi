import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { openStrategy } from "../../data";
import { StrategyForm } from "../../strategy-form";
export const metadata = { title: "Edit strategy" };
export default async function EditStrategy({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { w, s } = await openStrategy(params); if (!w.can("tasks.edit")) notFound();
  return <div className="max-w-3xl"><PageHeader title={`Edit ${s.name}`} /><StrategyForm w={w} s={s} /></div>;
}
