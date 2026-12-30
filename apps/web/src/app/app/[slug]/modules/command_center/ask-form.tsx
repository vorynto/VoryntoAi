import { randomUUID } from "node:crypto";
import { ActionForm, Submit } from "@/components/form";
import { Field, SelectField } from "@/components/ui";
import { ask } from "./actions";
export function AskForm({ slug, brands, brand, text }: { slug: string; brands: { id: string; name: string }[]; brand?: string; text?: string }) {
  return (
    <ActionForm action={ask} className="space-y-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={randomUUID()} />
      <Field label="What do you need?" hint="For example: Make a Diwali poster and a post for Friday." htmlFor="request"><textarea id="request" name="request" rows={4} required minLength={3} maxLength={2000} defaultValue={text} aria-describedby="request-hint" className="field" /></Field>
      <div className="flex flex-wrap items-end justify-between gap-4"><div className="min-w-48"><SelectField label="Brand" name="brand" defaultValue={brand} options={brands.map((b) => ({ value: b.id, label: b.name }))} /></div><Submit pendingLabel="Sending…">Make a plan</Submit></div>
    </ActionForm>
  );
}
