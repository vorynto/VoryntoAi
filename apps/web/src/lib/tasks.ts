export const STATUS = { todo: "To do", doing: "In progress", done: "Done" } as const;
export const PRIORITY = { low: "Low", normal: "Normal", high: "High" } as const;
export const REPEATS = { none: "Doesn’t repeat", daily: "Every day", weekly: "Every week", monthly: "Every month" } as const;
export const choices = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
/** Splits a comment so the people mentioned in it can stand out. Longer names first, so "@Priya Nair" isn't read as "@Priya". */
export function withNames(body: string, names: string[]): { text: string; who: boolean }[] {
  const all = [...new Set(names)].filter(Boolean).sort((a, b) => b.length - a.length).map((n) => `@${n}`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); if (!all.length) return [{ text: body, who: false }];
  return body.split(new RegExp(`(${all.join("|")})`)).map((text, i) => ({ text, who: i % 2 === 1 })).filter((p) => p.text);
}
/** Who a comment mentions: anyone whose whole name follows an @. Where two people share a name, the one picked in the box (sent as "id name") is meant. */
export function mentioned(body: string, people: { id: string; name: string }[], picked: string[]): string[] {
  const names = new Set(withNames(body, people.map((p) => p.name)).filter((p) => p.who).map((p) => p.text.slice(1)));
  return people.filter((p) => { if (!names.has(p.name)) return false; const same = picked.filter((x) => x.slice(37) === p.name); return !same.length || same.includes(`${p.id} ${p.name}`); }).map((p) => p.id);
}
/** How a due day reads next to a task, and whether it is late. Days are India time. */
export function due(day: string | null, today: string): { text: string; late: boolean } | null {
  if (!day) return null; const n = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  const text = n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }), timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  return { text, late: n < 0 };
}
