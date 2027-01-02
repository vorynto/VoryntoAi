"use client";
import { useState } from "react";
import { SelectField, TextField } from "@/components/ui";
import { UNITS } from "@/lib/poster-size";
/** Width, height and unit for a size that isn't on the list. */
export function OwnSize({ id = "own", required = true }: { id?: string; required?: boolean }) {
  const [unit, setUnit] = useState("px"); const u = UNITS[unit as keyof typeof UNITS];
  return <div className="grid gap-4 sm:grid-cols-3">
    <TextField label="Width" name="own_width" id={`${id}-width`} inputMode="decimal" required={required} maxLength={7} /><TextField label="Height" name="own_height" id={`${id}-height`} inputMode="decimal" required={required} maxLength={7} />
    <SelectField label="Measured in" name="own_unit" id={`${id}-unit`} value={unit} onChange={(e) => setUnit(e.target.value)} options={Object.entries(UNITS).map(([value, x]) => ({ value, label: x.name }))} />
    <p className="text-sm text-muted sm:col-span-3">Each side from {u.min} to {u.max} {u.name.toLowerCase()}, with the long side at most three times the short one.{unit === "px" ? " Use pixels for screens." : " Use this for print."}</p></div>;
}
