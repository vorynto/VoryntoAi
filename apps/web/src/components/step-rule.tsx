import Link from "next/link";
import { ActionForm, Submit, type FormAction } from "./form";
import { Panel } from "./ui";
/** Whether everyone has to use a second sign-in step. Only someone who already uses it can change this. */
export function StepRule({ done, action, on, label, hint, slug }: { done: boolean; action: FormAction; on: boolean; label: string; hint: string; slug?: string }) {
  return (
    <Panel title="Second sign-in step" description="A code from an app on your phone, as well as the password."><ActionForm action={action}>{slug && <input type="hidden" name="slug" value={slug} />}<fieldset disabled={!done}><label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="on" defaultChecked={on} className="mt-0.5 size-4" /><span className="font-medium">{label}<span className="mt-1 block max-w-prose font-normal text-muted">{hint}</span></span></label>
      {done ? <div className="mt-4"><Submit size="sm">Save</Submit></div> : <p className="mt-4 text-sm text-muted">To change this, <Link href="/account/security" className="text-link underline">set it up for yourself</Link> first.</p>}</fieldset></ActionForm></Panel>
  );
}
