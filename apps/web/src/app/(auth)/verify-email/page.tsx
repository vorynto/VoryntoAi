import { ActionForm, Submit } from "@/components/form";
import { safeNext } from "@/lib/format";
import { resendConfirmation } from "../actions";
import { PasteLink } from "../paste-link";
export const metadata = { title: "Check your email" };
export default async function Verify({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
  const q = await searchParams;
  return (<><p className="eyebrow">One more step</p><h1 className="text-[27px] md:text-[36px]">Check your email</h1><p className="mt-3 text-muted">We sent a confirmation link to <strong className="text-ink">{q.email ?? "your address"}</strong>. Open it to continue. If you already have an account with this address, log in instead.</p>
    <ActionForm action={resendConfirmation} className="mt-6"><input type="hidden" name="email" value={q.email ?? ""} /><input type="hidden" name="next" value={safeNext(q.next)} /><Submit variant="secondary">Send it again</Submit></ActionForm><PasteLink /></>);
}
