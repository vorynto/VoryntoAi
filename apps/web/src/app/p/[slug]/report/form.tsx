"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { HumanCheck } from "@/components/human-check";
import { Field, Notice, TextField } from "@/components/ui";
import { reportPage } from "./action";
import { REASONS } from "./reasons";
export function ReportForm({ slug }: { slug: string }) {
  const [sent, setSent] = useState(""); if (sent) return <Notice title="Report sent">{sent}</Notice>;
  return <ActionForm action={async (p, d) => { const r = await reportPage(p, d); if (r?.ok) setSent(r.ok); return r; }} className="space-y-5"><input type="hidden" name="slug" value={slug} />
    <fieldset><legend className="text-sm font-medium">What is wrong?</legend><div className="mt-2 space-y-2.5">{Object.entries(REASONS).map(([k, label]) => <label key={k} className="flex items-start gap-2.5"><input type="radio" name="reason" value={k} required className="mt-1 size-4 shrink-0" />{label}</label>)}</div></fieldset>
    <Field label="Tell us more" htmlFor="details"><textarea id="details" name="details" rows={5} required minLength={10} maxLength={2000} className="field" /></Field>
    <TextField label="Your email (optional)" name="email" type="email" maxLength={254} autoComplete="email" hint="Only so our team can ask you a question. The business never sees it." />
    <HumanCheck /><Submit pendingLabel="Sending…">Send report</Submit></ActionForm>;
}
