import { ActionForm, Submit } from "@/components/form";
import { safeNext } from "@/lib/format";
import { confirmLink } from "../../actions";
export const metadata = { title: "Continue" };
const copy: Record<string, [string, string]> = { signup: ["Confirm your email", "Confirm and continue"], magiclink: ["Sign in", "Sign in"], recovery: ["Reset your password", "Continue"] };
export default async function Confirm({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; next?: string }> }) {
  const q = await searchParams; const [title, label] = copy[q.type ?? ""] ?? copy.signup!;
  return <><h1 className="text-2xl">{title}</h1><p className="mt-2 text-muted">Press the button to finish.</p><ActionForm action={confirmLink} className="mt-6"><input type="hidden" name="token_hash" value={q.token_hash ?? ""} /><input type="hidden" name="type" value={q.type ?? ""} /><input type="hidden" name="next" value={safeNext(q.next)} /><Submit className="w-full">{label}</Submit></ActionForm></>;
}
