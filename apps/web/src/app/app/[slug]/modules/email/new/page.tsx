import { randomUUID } from "node:crypto";
import Link from "next/link";
import { EMAIL_DESIGNS } from "@vorynto/poster/email";
import { LANGUAGES } from "@vorynto/poster/model";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Empty, Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { aiStatus } from "../../poster_design/brief";
import { createEmail } from "../actions";
import { getBrands, marketer } from "../data";
export const metadata = { title: "New email" };
/** What each block looks like in the small drawings. */
const DRAWN: Record<string, string> = { heading: "h-2 w-3/4 bg-ink/70", extra_heading: "h-1.5 w-1/2 bg-ink/50", text: "h-4 w-full bg-ink/20", extra_text: "h-2.5 w-full bg-ink/15", hello: "h-1.5 w-1/4 bg-ink/40", offer: "h-3 w-full border-l-2 border-brand bg-brand/20", button: "h-2.5 w-1/3 bg-brand", image: "h-7 w-full bg-brand/30", divider: "h-px w-full bg-ink/30" };
export default async function NewEmail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { w, base } = await marketer(slug); const [brands, ai] = await Promise.all([getBrands(w), aiStatus(w)]); const credits = w.feature("ai_credits"), writes = ai.ai_ready && credits?.can_consume;
  return (
    <><p className="mb-3 text-sm"><Link href={base} className="text-link underline">Email Marketing</Link></p><PageHeader title="New email" description="Say what it’s about. You can change every word and arrange the blocks next." />
      {!brands.length ? <Panel><Empty title="Add a brand first">Emails use a brand’s name, colour and logo.<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel> : <ActionForm action={createEmail} className="max-w-2xl space-y-5"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={randomUUID()} />
        <Panel title="Start from a design"><fieldset><legend className="sr-only">Design</legend><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{Object.entries(EMAIL_DESIGNS).map(([key, x], i) => <label key={key} className="flex cursor-pointer flex-col rounded-lg border p-3 has-checked:border-brand has-checked:bg-tint has-focus-visible:outline-2"><span aria-hidden="true" className="flex h-28 flex-col gap-1.5 overflow-hidden rounded-md border bg-surface p-2.5">{x.slots.map((s, n) => <span key={n} className={`shrink-0 rounded-sm ${DRAWN[s]}`} />)}</span><span className="mt-3 flex items-center gap-2 text-sm font-semibold"><input type="radio" name="design" value={key} defaultChecked={i === 0} className="size-4" />{x.name}</span><span className="mt-1 text-xs text-muted">{x.about}</span></label>)}</div></fieldset></Panel>
        <Panel><div className="space-y-4">
          <Field label="What it’s about" htmlFor="about" hint="What’s new, who it’s for and what readers should do."><textarea id="about" name="about" rows={5} required minLength={5} maxLength={1000} aria-describedby="about-hint" className="field" /></Field>
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Brand" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} /><SelectField label="Language" name="language" options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} /></div>
          <TextField label="Offer or price (optional)" name="offer" maxLength={200} hint="Printed exactly as you type it." />
          <div className="grid gap-4 sm:grid-cols-2"><TextField label="Link for the button (optional)" name="link" type="url" maxLength={490} placeholder="https://" /><TextField label="Words on the button (optional)" name="button" maxLength={40} /></div>
          <TextField label="Name for your team (optional)" name="name" maxLength={120} /></div></Panel>
        {writes ? <div className="flex flex-wrap items-center gap-3"><Submit size="lg" name="ai" value="yes">Write it with AI</Submit><Submit size="lg" variant="secondary" name="ai" value="no">Use my words</Submit><p className="text-sm text-muted">AI uses one credit.</p></div>
          : <div><Submit size="lg">Start the email</Submit><p className="mt-3 text-sm text-muted">{!credits?.has_access ? "Your plan doesn’t include AI writing" : ai.ai_ready ? "You’ve used all your AI credits this month" : "AI isn’t available now"}, so the email starts from the words you type here.</p></div>}
      </ActionForm>}</>
  );
}
