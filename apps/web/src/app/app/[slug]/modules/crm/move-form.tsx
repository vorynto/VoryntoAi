"use client";
import { useState } from "react";
import { ActionForm, Submit, type FormAction } from "@/components/form";
import { SelectField, TextField } from "@/components/ui";
/** Asks why only when the lead is being marked as lost. */
export function MoveForm({ action, slug, lead, stages, current }: { action: FormAction; slug: string; lead: string; stages: { id: string; name: string; kind: string }[]; current: string }) {
  const [to, setTo] = useState(current); const lost = to !== current && stages.find((s) => s.id === to)?.kind === "lost";
  return (
    <ActionForm action={action} className="space-y-3"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="lead" value={lead} />
      <SelectField label="Where it is now" name="stage" value={to} onChange={(e) => setTo(e.target.value)} options={stages.map((s) => ({ value: s.id, label: s.name }))} />
      {lost && <TextField label="Why was it lost?" name="reason" required minLength={3} maxLength={300} />}<Submit size="sm" disabled={to === current}>Move</Submit>
    </ActionForm>
  );
}
