import { ActionForm, Submit } from "@/components/form";
import { TextField } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { updatePassword } from "../actions";
export const metadata = { title: "Choose a new password" };
export default async function Reset() { await requireUser("/reset-password"); return <><p className="eyebrow">Account help</p><h1 className="text-[27px] md:text-[36px]">Choose a new password</h1><ActionForm action={updatePassword} className="mt-6 space-y-4"><TextField label="New password" name="password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters, with a letter and a number. You’ll be signed out on other devices." /><Submit className="w-full">Save password</Submit></ActionForm></>; }
