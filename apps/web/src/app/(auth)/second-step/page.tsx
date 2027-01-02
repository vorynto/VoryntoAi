import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { TextField } from "@/components/ui";
import { safeNext } from "@/lib/format";
import { stepPending } from "@/lib/second-step";
import { getUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { passStep, passWithRecovery } from "./actions";
export const metadata = { title: "Enter your code" };
export default async function SecondStep({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next), user = (await getUser()) ?? redirect("/login"); if (!(await stepPending(await userClient(), user))) redirect(next);
  return (
    <><p className="eyebrow">Second step</p><h1 className="text-[27px] md:text-[36px]">Enter your code</h1><p className="mt-2 text-muted">Open your authenticator app and type the 6-digit code for {user.email}.</p>
      <ActionForm action={passStep} className="mt-6 space-y-4"><input type="hidden" name="next" value={next} /><TextField label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={9} autoFocus /><Submit className="w-full" pendingLabel="Checking…">Continue</Submit></ActionForm>
      <details className="mt-6 border-t pt-5"><summary className="text-sm font-semibold">I don’t have my phone</summary><p className="mt-3 text-sm text-muted">Use one of the recovery codes you saved. It turns the second step off so you can set it up again.</p>
        <ActionForm action={passWithRecovery} className="mt-4 space-y-4"><TextField label="Recovery code" name="recovery" autoComplete="off" required maxLength={40} /><Submit variant="secondary" className="w-full">Use recovery code</Submit></ActionForm></details>
      <form action={signOut} className="mt-6 border-t pt-5"><Submit variant="ghost" size="sm">Log out</Submit></form></>
  );
}
