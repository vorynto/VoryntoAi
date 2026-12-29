export const STATUS = { todo: "To do", doing: "In progress", done: "Done" } as const;
export const PRIORITY = { low: "Low", normal: "Normal", high: "High" } as const;
export const REPEATS = { none: "Doesn’t repeat", daily: "Every day", weekly: "Every week", monthly: "Every month" } as const;
export const choices = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
/** How a due day reads next to a task, and whether it is late. Days are India time. */
export function due(day: string | null, today: string): { text: string; late: boolean } | null {
  if (!day) return null; const n = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  const text = n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }), timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  return { text, late: n < 0 };
}
