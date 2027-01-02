import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { TextField } from "@/components/ui";
import { safeNext } from "@/lib/format";
import { signUp } from "../actions";
import { GoogleButton } from "../google";
export const metadata = { title: "Create an account" };
export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  const q = await searchParams; const next = safeNext(q.next, "/pricing");
  return (
    <>
      <h1 className="text-2xl">Create your account</h1>
      <p className="mt-1.5 text-sm text-muted">{next.startsWith("/checkout") ? "Next, you’ll add your company and confirm your plan." : next.startsWith("/invite") ? "Then you’ll join your team’s workspace." : "It takes about a minute."}</p>
      <GoogleButton next={next} />
      <ActionForm action={signUp} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next} />
        <TextField label="Full name" name="full_name" autoComplete="name" required maxLength={120} />
        <TextField label="Work email" name="email" type="email" autoComplete="email" defaultValue={q.email} required />
        <TextField label="Mobile number (optional)" name="phone" type="tel" autoComplete="tel" maxLength={20} />
        <TextField label="Password" name="password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters, with a letter and a number." />
        <label className="flex gap-3 text-sm"><input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-brand" /><span>I accept the <Link href="/terms-and-conditions" target="_blank" className="text-link underline">Terms</Link> and <Link href="/privacy-policy" target="_blank" className="text-link underline">Privacy Policy</Link></span></label>
        <Submit className="w-full" pendingLabel="Creating account…">Create account</Submit>
      </ActionForm>
      <p className="mt-6 border-t pt-5 text-sm text-muted">Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-link">Log in</Link></p>
    </>
  );
}
