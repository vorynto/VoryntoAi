import { SelectField, TextField } from "@/components/ui";
import { INTERVALS } from "@/lib/format";
export const SubscriptionFields = ({ plans, end }: { plans: { name: string; current_version_id: string | null; visibility: string }[]; end: string }) => (
  <><div className="grid gap-4 sm:grid-cols-2"><SelectField label="Plan" name="version" required placeholder="Choose a plan" defaultValue="" options={plans.filter((p) => p.current_version_id).map((p) => ({ value: p.current_version_id!, label: `${p.name}${p.visibility === "private" ? " (private)" : ""}` }))} />
    <SelectField label="Type" name="mode" options={[{ value: "assigned", label: "Paid, agreed offline" }, { value: "trial", label: "Trial" }, { value: "complimentary", label: "Complimentary" }]} />
    <SelectField label="Billing period" name="interval" options={Object.entries(INTERVALS).map(([value, label]) => ({ value, label }))} />
    <TextField label="Agreed price in rupees" name="amount" inputMode="decimal" hint="Per billing period, before GST. Blank uses the list price." />
    <TextField label="Ends on" name="ends_at" type="date" defaultValue={end} required /></div>
    <TextField label="Note" name="note" hint="Payment reference or reason. Kept in the audit log." required minLength={5} /></>
);
