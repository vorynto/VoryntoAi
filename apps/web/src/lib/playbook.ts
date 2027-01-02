import type { Workspace } from "./session";
import { UUID } from "./studio";
export type Kind = "strategy" | "persona" | "content" | "campaign" | "creative" | "lead" | "question" | "measure" | "benchmark" | "compliance";
/** In the order a company reads them: [heading, what it is]. */
export const KINDS: Record<Kind, [string, string]> = {
  compliance: ["Be careful with", "General reminders, not legal advice. Check the rules that apply to you."],
  strategy: ["What works", "Where to put your effort first."],
  persona: ["Who you’re talking to", "Typical customers. Yours may differ."],
  content: ["Post ideas", "Add your own facts and photos."],
  campaign: ["A campaign to try", "A plan for a few weeks."],
  creative: ["Design tips", "For posters, ads and covers."],
  lead: ["Ask every enquiry", "Questions that show who is ready."],
  question: ["Customers will ask you", "Write each answer once. Your team and your assistants can then use it."],
  measure: ["The number to watch", "One figure that tells you if it’s working."],
  benchmark: ["Typical figures", "From the source shown. Your own numbers matter more."],
};
/** The name a company's kind of business goes by here, or "" when it hasn't got one of its own. */
export const playbookFor = (asked: string | undefined, own: string | null, have: string[]): string => have.find((c) => c && c === asked) ?? have.find((c) => c && c === own) ?? "";
/** What a form starts with when someone picks an idea. Nothing in it is a fact about the company. */
export const asBrief = (i: { title: string; body: string }) => `${i.title}. ${i.body}`.slice(0, 600);
/** One published idea, for a form that was opened from the playbook. */
export async function ideaFrom(db: Workspace["db"], id: string | undefined, kinds: Kind[]) {
  if (!id || !UUID.test(id)) return null;
  return (await db.from("playbook_items").select("title, body").eq("id", id).eq("is_published", true).in("kind", kinds).maybeSingle()).data;
}
