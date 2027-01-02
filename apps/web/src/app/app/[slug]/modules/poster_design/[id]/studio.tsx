"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { cx, Field, Notice, Panel, StatusBadge } from "@/components/ui";
import type { PosterDocument } from "@vorynto/poster/model";
import { archivePoster, chooseVersion, submitPoster } from "../actions";
import { Decision } from "../decision";
import { Editor, type Photo } from "./editor";
import { Sizes, type Size } from "./sizes";
export type Version = { id: string; label: string; detail: string };
type Props = {
  slug: string; design: { id: string; status: string; current: string; approved: string | null }; document: PosterDocument; options: Version[]; history: Version[]; photos: Photo[]; words: string; postHref: string | null; format: string; family: Size[]; original: boolean; canMake: boolean;
  canEdit: boolean; canDecide: boolean; approval: { id: string; note: string; by: string; when: string } | null; feedback: { note: string; by: string } | null;
};
const FILES = [["png", "PNG"], ["jpeg", "JPEG"], ["webp", "WebP"], ["svg", "SVG"], ["pdf", "PDF"]] as const;
export function Studio({ slug, design: d, document, options, history, photos, words, postHref, format, family, original, canMake, canEdit, canDecide, approval, feedback }: Props) {
  const router = useRouter(); const [dirty, setDirty] = useState(false);
  // The editor keeps its undo history across its own saves, and starts again when a different version is opened.
  const [open, setOpen] = useState<{ version: string; mount: number; own: string | null }>({ version: d.current, mount: 0, own: null });
  if (d.current !== open.version) setOpen(d.current === open.own ? { ...open, version: d.current } : { version: d.current, mount: open.mount + 1, own: null });
  const onSaved = useCallback((version: string) => { setOpen((o) => ({ ...o, own: version })); router.refresh(); }, [router]);
  const leave = dirty ? "You have changes that aren’t saved. Discard them?" : undefined; const base = `/app/${slug}/modules/poster_design/${d.id}`;
  const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="design" value={d.id} /></>;
  return (
    <div data-wide className="space-y-5">
      {feedback && d.status === "changes_requested" && <Notice tone="warn" title={`${feedback.by} asked for changes`}><p className="whitespace-pre-line">{feedback.note}</p></Notice>}
      {options.length > 1 && <section aria-label="Designs to choose from" className="rounded-xl border bg-surface p-4"><p className="mb-3 text-sm text-muted">{canEdit ? "Pick a design to work on. The others stay here." : "The designs made from this brief."} {words}</p>
        <div className="-m-1 flex gap-3 overflow-x-auto p-1">{options.map((v) => (
          <ActionForm key={v.id} action={chooseVersion} confirm={v.id === d.current ? undefined : leave}>{hidden}<input type="hidden" name="version" value={v.id} />
            <button type="submit" disabled={!canEdit || v.id === d.current} aria-pressed={v.id === d.current} className={cx("block w-36 rounded-lg border p-2 text-left disabled:cursor-default", v.id === d.current ? "outline-2 outline-brand" : "hover:border-muted")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
              <span className="grid h-32 place-items-center"><img src={`/api/designs/preview/${v.id}`} alt="" className="max-h-32 max-w-full rounded-sm" /></span><span className="mt-1.5 block truncate text-sm font-medium">{v.label}</span></button></ActionForm>))}</div></section>}
      <Editor key={open.mount} slug={slug} design={d.id} version={d.current} initial={document} photos={photos} readOnly={!canEdit} reviewing={d.status === "in_review"} onDirty={setDirty} onSaved={onSaved} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Approval" action={<StatusBadge status={d.status} />}>
          {approval ? <div className="space-y-4 text-sm"><p>Sent by {approval.by}, {approval.when}.</p>{approval.note && <blockquote className="rounded-lg bg-sunken px-4 py-3 whitespace-pre-line">{approval.note}</blockquote>}{canDecide ? <Decision slug={slug} approval={approval.id} /> : <p className="text-muted">Waiting for someone who can approve.</p>}</div>
            : d.status === "approved" ? <p className="text-sm text-muted">This version is approved. If you save a change, the approved file stays as it is and the new version needs its own approval.</p>
            : canEdit ? <ActionForm action={submitPoster} className="space-y-3">{hidden}<input type="hidden" name="version" value={d.current} /><Field label="Note for the approver (optional)" htmlFor="submit-note"><textarea id="submit-note" name="note" rows={2} maxLength={1000} className="field" /></Field><Submit size="sm" disabled={dirty}>Send for approval</Submit>{dirty && <p className="text-sm text-muted">Save your changes first.</p>}</ActionForm>
            : <p className="text-sm text-muted">Not sent for approval yet.</p>}
        </Panel>
        <Panel title="Download" description={d.approved ? (d.approved === d.current ? "The approved poster, at full size." : "The last approved version, at full size. Your newer changes aren’t in it.") : undefined}>
          {d.approved ? <><div className="flex flex-wrap gap-2">{FILES.map(([k, l]) => <a key={k} href={`/api/designs/${d.id}/file/${k}`} download className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:border-muted">{l}</a>)}</div><p className="mt-3 text-sm text-muted">Print sizes come out at their real size, in RGB. Large ones have fewer dots per inch, because people see them from further away. Ask your printer to convert to CMYK if they need it.</p>{postHref && <p className="mt-3 border-t pt-3 text-sm"><Link href={postHref} className="font-semibold text-link">Create a social post with this poster</Link></p>}</> : <p className="text-sm text-muted">Full-size files are available once this poster is approved.</p>}
        </Panel>
        <Panel title="History"><ul className="max-h-64 divide-y overflow-y-auto text-sm">{history.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block font-medium">{v.label}</span><span className="block truncate text-muted">{v.detail}</span></span>
            {v.id === d.current ? <span className="text-xs font-semibold text-muted">Open</span> : canEdit && <ActionForm action={chooseVersion} confirm={leave}>{hidden}<input type="hidden" name="version" value={v.id} /><Submit size="sm" variant="ghost" pendingLabel="Opening…">Go back to this</Submit></ActionForm>}</li>))}</ul></Panel>
      </div>
      <Sizes slug={slug} design={d.id} format={format} family={family} original={original} canMake={canMake} dirty={dirty} />
      {canEdit && <div className="flex flex-wrap items-center gap-3 border-t pt-5">{original && <Link href={`${base}/brief`} className="text-sm font-semibold text-link">Edit the brief and make new designs</Link>}<ActionForm action={archivePoster} confirm="Archive this poster? It moves to Archived and can’t be edited or downloaded." className="ml-auto">{hidden}<Submit size="sm" variant="danger">Archive</Submit></ActionForm></div>}
    </div>
  );
}
