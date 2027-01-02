import { ActionForm, Submit } from "@/components/form";
import { TextField } from "@/components/ui";
import { requestReset } from "../actions";
import { PasteLink } from "../paste-link";
export const metadata = { title: "Reset your password" };
export default function Forgot() { return <><p className="eyebrow">Account help</p><h1 className="text-[27px] md:text-[36px]">Reset your password</h1><p className="mt-2 text-sm text-muted">We’ll email you a link to choose a new one.</p><ActionForm action={requestReset} className="mt-6 space-y-4"><TextField label="Email" name="email" type="email" autoComplete="email" required /><Submit className="w-full">Send reset link</Submit></ActionForm><PasteLink /></>; }
