import { SelectField, TextField } from "@/components/ui";
import { CONSENT, fromPaise, sourceOptions } from "@/lib/leads";
export type LeadValues = { name: string; phone: string; email: string; city: string; interest: string; value_minor: number | null; source: string; campaign: string; ad_set: string; ad: string; consent: string };
/** The details of a lead, for adding and editing. */
export const LeadFields = ({ v }: { v?: LeadValues }) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Name" name="name" required maxLength={120} defaultValue={v?.name} autoComplete="off" /><TextField label="Phone" name="phone" type="tel" maxLength={30} defaultValue={v?.phone} autoComplete="off" />
      <TextField label="Email" name="email" type="email" maxLength={254} defaultValue={v?.email} autoComplete="off" /><TextField label="City" name="city" maxLength={120} defaultValue={v?.city} autoComplete="off" />
      <TextField label="Interested in" name="interest" maxLength={200} defaultValue={v?.interest} /><TextField label="Value in rupees" name="value" inputMode="decimal" maxLength={20} defaultValue={fromPaise(v?.value_minor ?? null)} />
      <SelectField label="Came from" name="source" defaultValue={v?.source ?? "phone"} options={sourceOptions(v?.source)} /><SelectField label="Consent" name="consent" defaultValue={v?.consent ?? "unknown"} options={Object.entries(CONSENT).map(([value, label]) => ({ value, label }))} />
    </div>
    <details open={Boolean(v?.campaign || v?.ad_set || v?.ad)}><summary className="text-sm font-semibold text-link">Campaign details</summary><div className="mt-3 grid gap-4 sm:grid-cols-3"><TextField label="Campaign" name="campaign" maxLength={120} defaultValue={v?.campaign} /><TextField label="Ad set" name="ad_set" maxLength={120} defaultValue={v?.ad_set} /><TextField label="Advertisement" name="ad" maxLength={120} defaultValue={v?.ad} /></div></details>
  </>
);
