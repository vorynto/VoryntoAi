import { ActionForm, Submit } from "@/components/form";
import { Badge, Notice, Panel } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { preview, restore } from "./actions";
const DONE: Record<string, [string, "info" | "warn"]> = { saved: ["Draft saved. Visitors don’t see it yet.", "info"], published: ["Published. Visitors see it now.", "info"], unpublished: ["Your draft is saved but not published. Check that it has text, and that its picture is described, then publish again.", "warn"], down: ["Taken off the website. Your text is kept here.", "info"], archived: ["Archived. Publish it to bring it back.", "info"], restored: ["The earlier version is your draft now. Publish it to show it to visitors.", "info"] };
export type Query = Promise<{ done?: string }>;
export async function Done({ query }: { query: Query }) { const { done = "" } = await query, m = Object.hasOwn(DONE, done) ? DONE[done] : undefined; return m ? <div role="status" className="mb-5"><Notice tone={m[1]}>{m[0]}</Notice></div> : null; }
type Doc = { id: string; version: number; live_version: number | null; archived: boolean };
export function State({ d, words }: { d: Doc | undefined; words?: boolean }) {
  if (d?.archived) return <Badge>Archived</Badge>; if (!d?.live_version) return <>{words && <Badge>Original words</Badge>}{(d || !words) && <Badge tone="warn">Draft</Badge>}</>;
  return <><Badge tone="good">Published</Badge>{d.live_version < d.version && <Badge tone="warn">Newer draft</Badge>}</>;
}
export const PreviewButton = ({ path, children }: { path: string; children: React.ReactNode }) => <form action={preview}><input type="hidden" name="path" value={path} /><Submit variant="secondary">{children}</Submit></form>;
export const History = ({ doc, back, versions }: { doc: Doc; back: string; versions: { version: number; created_at: string; profiles: { full_name: string } | null }[] }) => versions.length > 1 && (
  <Panel title="Earlier versions" description="Bringing one back makes it your draft. Visitors see it once you publish."><ul className="-my-2 divide-y">{versions.map((v) => <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span>Version {v.version}, {dateTime(v.created_at)}{v.profiles?.full_name && `, ${v.profiles.full_name}`}</span><span className="flex items-center gap-2">{v.version === doc.live_version && <Badge tone="good">Published</Badge>}{v.version === doc.version ? <Badge>Newest</Badge> : <ActionForm action={restore}><input type="hidden" name="doc" value={doc.id} /><input type="hidden" name="version" value={doc.version} /><input type="hidden" name="back" value={back} /><input type="hidden" name="from" value={v.version} /><Submit size="sm" variant="secondary">Bring back version {v.version}</Submit></ActionForm>}</span></li>)}</ul></Panel>);
