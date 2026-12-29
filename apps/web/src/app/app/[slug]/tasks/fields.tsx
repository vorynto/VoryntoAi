import { Field, SelectField, TextField } from "@/components/ui";
import { choices, PRIORITY, REPEATS } from "@/lib/tasks";
type V = { title: string; details: string; brand_id: string | null; priority: string; due_day: string | null; repeats: string; assigned_to: string | null };
export function TaskFields({ v, brands, people, locked }: { v?: V; brands: { id: string; name: string }[]; people: { value: string; label: string }[]; locked?: boolean }) {
  return (
    <div className="space-y-4">
      <TextField label="What needs doing" name="title" required maxLength={160} defaultValue={v?.title} />
      <Field label="Details (optional)" htmlFor="details"><textarea id="details" name="details" rows={4} maxLength={4000} defaultValue={v?.details} className="field" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Who does it" name="assigned_to" placeholder="Nobody yet" defaultValue={v?.assigned_to ?? ""} options={people} />
        {!locked && <SelectField label="Brand" name="brand" placeholder="Whole company" defaultValue={v?.brand_id ?? ""} options={brands.map((b) => ({ value: b.id, label: b.name }))} />}
        <TextField label="Due (optional)" name="due" type="date" defaultValue={v?.due_day ?? undefined} />
        <SelectField label="Priority" name="priority" defaultValue={v?.priority ?? "normal"} options={choices(PRIORITY)} />
        <SelectField label="Repeats" name="repeats" defaultValue={v?.repeats ?? "none"} options={choices(REPEATS)} hint="The next one is made when you finish this one." />
      </div>
    </div>
  );
}
