import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Notice, TextField } from "@/components/ui";
import { safeNext } from "@/lib/format";
import { sendMagicLink, signIn } from "../actions";
import { GoogleButton } from "../google";
import { PasteLink } from "../paste-link";
export const metadata = { title: "Log in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const q = await searchParams; const next = safeNext(q.next);
  return (
    <>
      <p className="eyebrow">Welcome back</p><h1 className="text-[27px] md:text-[36px]">Sign in</h1>
      {q.error && <div className="mt-4"><Notice tone="danger">Sign-in didn’t complete. Try again.</Notice></div>}
      <GoogleButton next={next} />
      <ActionForm action={signIn} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next} />
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
        <Submit className="w-full" pendingLabel="Logging in…">Log in</Submit>
      </ActionForm>
      <p className="mt-4 text-sm"><Link href="/forgot-password" className="text-link hover:underline">Forgot your password?</Link></p>
      <details className="mt-6 border-t pt-5"><summary className="text-sm font-semibold">Email me a sign-in link instead</summary>
        <ActionForm action={sendMagicLink} className="mt-4 space-y-4"><input type="hidden" name="next" value={next} /><TextField id="magic-email" label="Email" name="email" type="email" autoComplete="email" required /><Submit variant="secondary" className="w-full">Send link</Submit></ActionForm></details>
      <PasteLink />
      <p className="mt-6 border-t pt-5 text-sm text-muted">New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-link">Create an account</Link></p>
    </>
  );
}
