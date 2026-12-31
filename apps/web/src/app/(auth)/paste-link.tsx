import { ActionForm, Submit } from "@/components/form";
import { TextField } from "@/components/ui";
import { usePastedLink } from "./actions";
export const PasteLink = () => (
  <details className="mt-6 border-t pt-5"><summary className="text-sm font-semibold">The link in the email doesn’t open?</summary>
    <p className="mt-3 text-sm text-muted">Some internet providers block it. In the email, right-click the link (on a phone, press and hold it) and copy its address. Then paste it here.</p>
    <ActionForm action={usePastedLink} className="mt-4 space-y-4"><TextField label="Link from the email" name="link" autoComplete="off" required /><Submit className="w-full">Continue</Submit></ActionForm></details>
);
