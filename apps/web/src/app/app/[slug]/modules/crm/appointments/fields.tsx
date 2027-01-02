import { Field, SelectField, TextField } from "@/components/ui";
import { PLACES } from "@/lib/appointments";
type People = { value: string; label: string }[];
/** A list of amounts that always includes the one in use. */
export const choices = (all: number[], now: number | undefined, word: (n: number) => string) => [...new Set([...all, ...(now === undefined ? [] : [now])])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: word(n) }));
export const length = (n: number) => (n % 60 || !n ? `${n} minutes` : n === 60 ? "1 hour" : `${n / 60} hours`);
export const LENGTHS = [15, 30, 45, 60, 90, 120];
/** When it is, how long, and who takes it. */
export const WhenFields = ({ at, minutes, host, people }: { at?: string; minutes?: number; host: string; people: People }) => (
  <><TextField label="Date and time" id="visit-at" name="at" type="datetime-local" required defaultValue={at} hint="India time" /><SelectField label="How long" id="visit-minutes" name="minutes" defaultValue={String(minutes ?? 30)} options={choices(LENGTHS, minutes, length)} /><SelectField label="Who takes it" id="visit-host" name="host" defaultValue={people.some((p) => p.value === host) ? host : ""} placeholder="Choose someone" required options={people} /></>
);
export const VisitFields = ({ people, host, email }: { people: People; host: string; email: string }) => (
  <><TextField label="What is it?" id="visit-title" name="title" required maxLength={120} placeholder="Site visit" /><WhenFields host={host} people={people} /><SelectField label="How you meet" name="place_kind" defaultValue="visit" options={Object.entries(PLACES).map(([value, label]) => ({ value, label }))} /><TextField label="Place or link (optional)" name="place" maxLength={300} />
    <Field label="Note for your team (optional)" htmlFor="visit-note"><textarea id="visit-note" name="visit_note" rows={2} maxLength={1000} className="field" /></Field>{email && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="tell" className="mt-0.5 size-4 shrink-0" /><span className="min-w-0 break-words">Email {email} the details, a reminder and any change</span></label>}</>
);
