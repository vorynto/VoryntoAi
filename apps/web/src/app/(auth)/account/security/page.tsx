import Link from "next/link";
import { Notice } from "@/components/ui";
import type { StepState } from "@/lib/second-step";
import { requireUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { Manage } from "./manage";
export const metadata = { title: "Sign-in security" };
export default async function Security({ searchParams }: { searchParams: Promise<{ need?: string; recovered?: string }> }) {
  const q = await searchParams, user = await requireUser("/account/security"), { data, error } = await (await userClient()).rpc("second_step_state"); if (error) throw new Error(error.message);
  const s = data as StepState, on = user.factors?.some((f) => f.status === "verified") === true, who = q.need === "staff" && s.staff ? "The Super Admin portal" : s.workspaces.find((w) => w.slug === q.need)?.name;
  return (
    <><p className="eyebrow">Your account</p><h1 className="text-[27px] md:text-[36px]">Sign-in security</h1>
      <div className="mt-4 space-y-4 empty:hidden">{who && !on && <Notice tone="warn" title={`${who} needs a second sign-in step`}>Set it up below to open it. It takes about a minute.</Notice>}{q.recovered && !on && <Notice tone="warn">The second step is now off. Set it up again on your new phone.</Notice>}{on && s.codes_left < 3 && <Notice tone="warn">You have {s.codes_left} recovery {s.codes_left === 1 ? "code" : "codes"} left. Make new ones below.</Notice>}</div>
      <p className="mt-4 text-muted">With a second step, a password alone can’t open your account. You also type a code from an app on your phone.</p>
      <Manage on={on} />
      <p className="mt-6 border-t pt-5 text-sm"><Link href="/app" className="font-semibold text-link">Back to your workspace</Link></p></>
  );
}
