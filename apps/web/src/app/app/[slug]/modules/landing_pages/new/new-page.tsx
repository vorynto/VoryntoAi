"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { SelectField, TextField } from "@/components/ui";
import { TEMPLATES, toAddress } from "@/lib/landing";
import { createPage } from "../actions";
export function NewPage({ slug, brands, site }: { slug: string; brands: { id: string; name: string }[]; site: string }) {
  const [name, setName] = useState(""); const [own, setOwn] = useState<string | null>(null); const address = own ?? toAddress(name);
  return (
    <ActionForm action={createPage} className="space-y-5"><input type="hidden" name="slug" value={slug} />
      <SelectField label="Brand" name="brand" required options={brands.map((b) => ({ value: b.id, label: b.name }))} />
      <TextField label="Page name" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} hint="For your team, and the campaign name on leads that come without one." />
      <TextField label="Address" name="address" required minLength={3} maxLength={60} value={address} onChange={(e) => setOwn(e.target.value)} onBlur={() => own !== null && setOwn(toAddress(own) || null)} hint={<span className="break-all">{site}/p/{address || "your-page"}</span>} />
      <fieldset><legend className="mb-1.5 text-sm font-medium">Start from</legend><div className="grid gap-2 sm:grid-cols-2">{TEMPLATES.map((t, i) => <label key={t.key} className="flex items-start gap-2.5 rounded-lg border p-3 text-sm has-checked:border-brand has-checked:bg-tint"><input type="radio" name="template" value={t.key} defaultChecked={i === 0} className="mt-0.5" /><span><span className="block font-semibold">{t.name}</span><span className="text-muted">{t.use}</span></span></label>)}</div></fieldset>
      <Submit>Create page</Submit>
    </ActionForm>
  );
}
