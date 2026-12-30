import { ActionForm, Submit } from "@/components/form";
import { Field, Panel, SelectField, TextField } from "@/components/ui";
import type { Workspace } from "@/lib/session";
import { activeBrands } from "../tasks/data";
import { saveEntry } from "./actions";
import { ENTRY_KINDS } from "./kinds";
type Entry = { id: string; kind: string; title: string; notes: string; brand_id: string | null; from_day: string; to_day: string };
export async function EntryForm({ w, entry, day }: { w: Workspace; entry?: Entry; day?: string }) {
  const brands = await activeBrands(w); if (entry?.brand_id && !brands.some((b) => b.id === entry.brand_id)) brands.push({ id: entry.brand_id, name: "Its archived brand" });
  return (
    <Panel><ActionForm action={saveEntry} className="space-y-4"><input type="hidden" name="slug" value={w.tenant.slug} />{entry && <input type="hidden" name="entry" value={entry.id} />}
      <fieldset disabled={!w.can("tasks.edit")} className="space-y-4">
        <TextField label="Title" name="title" required maxLength={160} defaultValue={entry?.title} />
        <div className="grid gap-4 sm:grid-cols-2"><SelectField label="What it is" name="kind" options={Object.entries(ENTRY_KINDS).map(([value, label]) => ({ value, label }))} defaultValue={entry?.kind ?? "campaign"} />
          <SelectField label="Brand" name="brand" placeholder="Whole company" options={brands.map((b) => ({ value: b.id, label: b.name }))} defaultValue={entry?.brand_id ?? ""} />
          <TextField label="Starts" name="from" type="date" required defaultValue={entry?.from_day ?? day} /><TextField label="Ends" name="to" type="date" hint="Leave blank if it’s one day." defaultValue={entry && entry.to_day !== entry.from_day ? entry.to_day : ""} /></div>
        <Field label="Notes (optional)" htmlFor="notes"><textarea id="notes" name="notes" rows={4} maxLength={2000} defaultValue={entry?.notes} className="field" /></Field>
        {w.can("tasks.edit") && <Submit>{entry ? "Save" : "Add to calendar"}</Submit>}
      </fieldset></ActionForm></Panel>
  );
}
