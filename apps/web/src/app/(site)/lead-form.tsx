import { ActionForm, Submit } from "@/components/form";
import { HumanCheck } from "@/components/human-check";
import { Field, TextField } from "@/components/ui";
import { submitLead } from "./lead-action";
export const LeadForm = ({ kind, message = "" }: { kind: "contact" | "demo" | "enterprise"; message?: string }) => (
  <ActionForm action={submitLead} resetOnOk className="card max-w-[600px] space-y-3.5">
    <input type="hidden" name="kind" value={kind} />
    <div className="hidden" aria-hidden="true"><input name="website_url" tabIndex={-1} autoComplete="off" /></div>
    <TextField label="Your name" name="name" required autoComplete="name" maxLength={120} />
    <TextField label="Work email" name="email" type="email" required autoComplete="email" />
    <div className="grid gap-3.5 sm:grid-cols-2"><TextField label="Phone (optional)" name="phone" type="tel" autoComplete="tel" maxLength={20} /><TextField label="Company (optional)" name="company" autoComplete="organization" maxLength={120} /></div>
    {kind === "demo" && <TextField label="When suits you?" name="preferred_time" placeholder="For example, weekday mornings" maxLength={120} />}
    <Field label={kind === "demo" ? "What would you like to see?" : "How can we help?"} htmlFor="message"><textarea id="message" name="message" rows={4} maxLength={4000} defaultValue={message} className="field" /></Field>
    <HumanCheck />
    <Submit>{kind === "demo" ? "Request a demo" : "Send message"}</Submit>
  </ActionForm>
);
