import type { Tone } from "@/components/ui";
import { CONSENT, SOURCES } from "./leads";
/* Words for automations. What each step does, and what is allowed, is decided in the database. */
export type Step = { type: string } & Record<string, unknown>;
export type Config = { stage?: string; hours?: number | string; days?: number[]; time?: string };
export type Draft = { name: string; brand: string | null; trigger: string; config: Config; steps: Step[] };
export const TRIGGERS = { lead_created: "A new lead arrives", lead_enquiry: "A lead enquires again", lead_stage: "A lead moves to a stage", lead_waiting: "Nobody has contacted a new lead", visit_booked: "An appointment is booked", visit_came: "Someone came to their appointment", visit_missed: "Someone missed their appointment", visit_cancelled: "An appointment is cancelled", schedule: "At a set time" } as const;
export const STEPS = { assign: "Give the lead to someone", stage: "Move the lead to a stage", follow_up: "Plan a follow-up", note: "Add a note to the lead", task: "Create a task", notify: "Tell someone", email: "Send a follow-up email", webhook: "Send the lead to another system", wait: "Wait", only_if: "Only carry on if", split: "Take one of two paths" } as const;
export type StepType = keyof typeof STEPS;
export const stepsFor = (trigger: string) => (Object.keys(STEPS) as StepType[]).filter((t) => trigger !== "schedule" || ["task", "notify", "wait"].includes(t));
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const TEXT_OPS = { is: "is", is_not: "is not", contains: "contains" }, IS = { is: "is", is_not: "is not" }, YES = { yes: "Yes", no: "No" };
export const CONDITIONS: Record<string, { label: string; ops: Record<string, string>; values?: Record<string, string>; kind?: "stage" | "money" | "none" }> = {
  source: { label: "Where they came from", ops: IS, values: SOURCES }, interest: { label: "What they’re interested in", ops: TEXT_OPS }, city: { label: "City", ops: TEXT_OPS }, campaign: { label: "Campaign", ops: TEXT_OPS }, consent: { label: "Consent", ops: IS, values: CONSENT },
  stage: { label: "Stage", ops: IS, kind: "stage" }, value: { label: "Value", ops: { at_least: "is at least", below: "is below" }, kind: "money" }, owner: { label: "Has an owner", ops: YES, kind: "none" }, contacted: { label: "Someone has contacted them", ops: YES, kind: "none" },
};
export const newStep = (type: StepType): Step => ({ type, ...({ assign: { to: "rotation", unowned: true }, stage: { stage: "" }, follow_up: { minutes: 1440, text: "" }, note: { text: "" }, task: { text: "", to: "", days: 0, priority: "normal" }, notify: { text: "", to: "owner" }, email: { email: "" }, webhook: { webhook: "" }, wait: { minutes: 1440 }, only_if: { field: "source", op: "is", value: "form" }, split: { field: "source", op: "is", value: "form" } } as const)[type] });
export const UNITS = { "1": "minutes", "60": "hours", "1440": "days" } as const;
/** 2880 to [2, 1440]: the largest unit that divides evenly. */
export const split = (minutes: unknown): [string, string] => { const n = Number(minutes); if (!n) return ["", "60"]; const u = [1440, 60, 1].find((x) => n % x === 0)!; return [String(n / u), String(u)]; };
export const span = (minutes: unknown) => { const [n, u] = split(minutes); const w = UNITS[u as keyof typeof UNITS]; return `${n} ${n === "1" ? w.slice(0, -1) : w}`; };
/** A step as it is drawn. A split holds the steps of its two paths. The database keeps them in one flat list with markers. */
export type Node = Step & { key: number; yes?: Node[]; no?: Node[] };
export const PATHS = { yes: "If so", no: "Otherwise" } as const;
export type Path = keyof typeof PATHS;
export function toNodes(steps: Step[]): Node[] {
  const top: Node[] = []; let into = top, split: Node | null = null;
  steps.forEach((s, key) => { if (s.type === "otherwise" && split) into = split.no!; else if (s.type === "merge") { into = top; split = null; } else { const n: Node = { ...s, key, ...(s.type === "split" && { yes: [], no: [] }) }; into.push(n); if (s.type === "split") { split = n; into = n.yes!; } } });
  return top;
}
export const toSteps = (nodes: Node[]): Step[] => nodes.flatMap(({ yes, no, ...n }) => { const s: Step = { ...n, key: undefined }; return yes ? [s, ...toSteps(yes), { type: "otherwise" }, ...toSteps(no!), { type: "merge" }] : [s]; });
/** Every step in the order people see it, which is how the database counts them in its messages. */
export const inOrder = (nodes: Node[]): Node[] => nodes.flatMap((n) => [n, ...inOrder(n.yes ?? []), ...inOrder(n.no ?? [])]);
/** Changes the list that holds a step, or one path of a split when `path` is given. */
export function editList(nodes: Node[], at: number | null, path: Path | null, change: (list: Node[]) => Node[]): Node[] {
  if (at === null) return change(nodes);
  if (path) return nodes.map((n) => (n.key === at ? { ...n, [path]: change(n[path]!) } : n));
  return nodes.some((n) => n.key === at) ? change(nodes) : nodes.map((n) => (n.yes ? { ...n, yes: editList(n.yes, at, null, change), no: editList(n.no!, at, null, change) } : n));
}
type Names = { stage: (id: string) => string };
export function whenWords(trigger: string, c: Config, n: Names): string {
  if (trigger === "lead_stage") return c.stage ? `A lead moves to ${n.stage(c.stage)}` : "A lead moves to any stage"; if (trigger === "lead_waiting") return `Nobody has contacted a new lead for ${span(Number(c.hours) * 60)}`;
  if (trigger === "schedule") return `${(c.days ?? []).length === 7 ? "Every day" : `Every ${new Intl.ListFormat("en").format((c.days ?? []).map((d) => DAYS[d - 1]!))}`} at ${c.time}`; return TRIGGERS[trigger as keyof typeof TRIGGERS] ?? trigger;
}
/** Ready-made starting points. The wording is a suggestion and can all be changed. */
export const STARTERS: { id: string; title: string; about: string; draft: Omit<Draft, "brand"> }[] = [
  { id: "share", title: "Share out new leads", about: "Gives each new lead to the next person in your rotation, with a call planned in an hour.", draft: { name: "Share out new leads", trigger: "lead_created", config: {}, steps: [{ type: "assign", to: "rotation", unowned: true }, { type: "follow_up", minutes: 60, text: "First call" }] } },
  { id: "chase", title: "Chase leads nobody has called", about: "After four hours without contact, reminds the lead’s owner and adds a task.", draft: { name: "Chase leads nobody has called", trigger: "lead_waiting", config: { hours: 4 }, steps: [{ type: "notify", to: "owner", text: "This lead is still waiting for a first call" }, { type: "task", text: "Call this lead", to: "owner", days: 0, priority: "high" }] } },
  { id: "emails", title: "Follow up by email", about: "Sends an email, waits three days, and sends another if nobody has spoken to them yet.", draft: { name: "Follow up by email", trigger: "lead_created", config: {}, steps: [{ type: "email", email: "" }, { type: "wait", minutes: 4320 }, { type: "only_if", field: "contacted", op: "no", value: "" }, { type: "email", email: "" }] } },
  { id: "paths", title: "Answer ad leads first", about: "Leads from Meta ads get a call in 15 minutes. Everyone else gets one the next day.", draft: { name: "Answer ad leads first", trigger: "lead_created", config: {}, steps: [{ type: "assign", to: "rotation", unowned: true }, { type: "split", field: "source", op: "is", value: "meta_ads" }, { type: "follow_up", minutes: 15, text: "Call now, they just saw the ad" }, { type: "otherwise" }, { type: "follow_up", minutes: 1440, text: "First call" }, { type: "merge" }] } },
  { id: "missed", title: "Win back missed appointments", about: "When someone doesn’t come, plans a call for two hours later and tells the lead’s owner.", draft: { name: "Win back missed appointments", trigger: "visit_missed", config: {}, steps: [{ type: "follow_up", minutes: 120, text: "They missed their appointment. Offer a new time." }, { type: "notify", to: "owner", text: "This lead missed their appointment" }] } },
  { id: "weekly", title: "Weekly routine", about: "Creates a task every Monday morning.", draft: { name: "Weekly routine", trigger: "schedule", config: { days: [1], time: "09:30" }, steps: [{ type: "task", text: "Plan this week’s posts", to: "", days: 0, priority: "normal" }] } },
  { id: "blank", title: "Start from nothing", about: "Choose what starts it and add your own steps.", draft: { name: "", trigger: "lead_created", config: {}, steps: [] } },
];
export type Outcome = { type: string; result: string; why?: string; to?: string | null; stage?: string; at?: string; path?: string };
const WHY: Record<string, string> = { has_owner: "The lead already has an owner", same: "Already like that", no_rotation: "Nobody in the rotation can take this lead", closed: "The lead is already won or lost", no_owner: "The lead has no owner", no_email: "The lead has no email address", no_consent: "The lead hasn’t agreed to be contacted", asked_to_stop: "They asked not to get emails", had_it: "They’ve already had this email", other_brand: "The email belongs to another brand" };
export const skipped = (why: string | undefined) => WHY[why ?? ""] ?? "Not needed";
const LOST: Record<string, string> = { not_found: "No website has that address. Check it for typing mistakes.", private: "That address isn’t on the public internet, so we can’t reach it.", unreachable: "It didn’t answer in time, or its security certificate isn’t valid.", subscription_inactive: "The workspace’s subscription stopped before it was sent." };
/** How passing one lead on went, in words. */
export function delivered(d: { status: string; attempts: number; code: number | null; error: string | null }): { label: string; tone: Tone; detail?: string } {
  const detail = d.error ? (d.error === "refused" ? `It answered with error ${d.code}.` : LOST[d.error] ?? "Something went wrong.") : undefined;
  return d.status === "sent" ? { label: "Arrived", tone: "good" } : d.status === "failed" ? { label: "Didn’t arrive", tone: "danger", detail } : d.attempts && d.status === "queued" ? { label: "Trying again", tone: "warn", detail } : { label: "On its way", tone: "neutral" };
}
