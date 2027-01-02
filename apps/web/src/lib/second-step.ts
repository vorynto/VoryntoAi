import type { SupabaseClient, User } from "@supabase/supabase-js";
/** True when this person uses a second step and hasn't passed it in this session. The database refuses them too; this only chooses the page to show. */
export async function stepPending(db: Pick<SupabaseClient, "auth">, user: User): Promise<boolean> {
  return user.factors?.some((f) => f.status === "verified") === true && !(await stepDone(db));
}
export async function stepDone(db: Pick<SupabaseClient, "auth">): Promise<boolean> { return levelOf((await db.auth.getSession()).data.session?.access_token) === "aal2"; }
/** How strongly a session signed in, as written in its token. */
export function levelOf(token: string | undefined): string | null {
  try { return (JSON.parse(Buffer.from(token!.split(".")[1]!, "base64url").toString("utf8")) as { aal?: string }).aal ?? null; } catch { return null; }
}
export type StepState = { staff: boolean; codes_left: number; workspaces: { name: string; slug: string }[] };
/** People type codes with spaces or dashes. */
export const cleanCode = (s: string) => s.replace(/[\s-]/g, "");
