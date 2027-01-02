"use client";
import { useEffect, useRef, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { HumanCheck } from "@/components/human-check";
import { Field, SelectField, TextField } from "@/components/ui";
import { sendEnquiry } from "./action";
export function Enquiry({ token, page, variant, options, consent, utm }: { token: string; page?: string; variant?: string; options: string[]; consent: string; utm: Record<string, string> }) {
  const [sent, setSent] = useState(""); const done = useRef<HTMLDivElement>(null); useEffect(() => { if (sent) done.current?.focus(); }, [sent]);
  if (sent) return <div ref={done} tabIndex={-1} role="status" className="rounded-xl bg-tint p-6"><h2 className="text-xl">Sent</h2><p className="mt-2 whitespace-pre-line">{sent}</p></div>;
  return (
    <ActionForm action={async (p, d) => { const r = await sendEnquiry(p, d); if (r?.ok) setSent(r.ok); return r; }} className="space-y-5"><input type="hidden" name="token" value={token} />{page && <input type="hidden" name="page" value={page} />}{variant && <input type="hidden" name="variant" value={variant} />}{Object.entries(utm).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="hidden" aria-hidden="true"><input name="website_url" tabIndex={-1} autoComplete="off" /></div>
      <TextField label="Your name" name="name" required maxLength={120} autoComplete="name" /><TextField label="Phone" name="phone" type="tel" required maxLength={30} autoComplete="tel" /><TextField label="Email (optional)" name="email" type="email" maxLength={254} autoComplete="email" /><TextField label="City (optional)" name="city" maxLength={120} autoComplete="address-level2" />
      {options.length ? <SelectField label="What are you interested in?" name="interest" placeholder="Choose one" options={options} /> : <TextField label="What are you interested in? (optional)" name="interest" maxLength={200} />}
      <Field label="Message (optional)" htmlFor="message"><textarea id="message" name="message" rows={3} maxLength={2000} className="field" /></Field>
      <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0" />{consent}</label><HumanCheck /><Submit size="lg" className="w-full" pendingLabel="Sending…">Send enquiry</Submit>
    </ActionForm>
  );
}
