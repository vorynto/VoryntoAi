import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Badge } from "@/components/ui";
import { due } from "@/lib/tasks";
import { setStatus } from "./actions";
export type TaskRow = { id: string; title: string; status: string; priority: string; due_day: string | null; repeats: string; assigned_to: string | null; made_by: string; brands: { name: string } | null; leads: { id: string; name: string } | null; task_steps: { done: boolean }[] };
export function TaskCard({ t, slug, today, who, act }: { t: TaskRow; slug: string; today: string; who?: string; act: boolean }) {
  const d = t.status === "done" ? null : due(t.due_day, today); const next = { todo: ["doing", "Start"], doing: ["done", "Mark done"], done: ["todo", "Reopen"] }[t.status]!;
  return (
    <li className="rounded-lg border bg-surface p-4 text-sm">
      <Link href={`/app/${slug}/tasks/${t.id}`} className={`font-medium break-words hover:text-link ${t.status === "done" ? "text-muted" : ""}`}>{t.title}</Link>
      <p className="mt-1 break-words text-muted">{[t.brands?.name, t.leads?.name, who].filter(Boolean).join(", ")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {d && <Badge tone={d.late ? "danger" : d.text === "Today" ? "warn" : "neutral"}>{d.late ? `Late: ${d.text}` : d.text}</Badge>}{t.priority === "high" && t.status !== "done" && <Badge tone="warn">High</Badge>}{t.task_steps.length > 0 && <Badge>{t.task_steps.filter((s) => s.done).length} of {t.task_steps.length} steps</Badge>}{t.repeats !== "none" && <Badge>Repeats</Badge>}
        {act && <ActionForm action={setStatus} className="ml-auto"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="task" value={t.id} /><input type="hidden" name="status" value={next[0]} /><Submit size="sm" variant="ghost" aria-label={`${next[1]}: ${t.title}`}>{next[1]}</Submit></ActionForm>}
      </div>
    </li>
  );
}
