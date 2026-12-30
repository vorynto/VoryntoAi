import type { ReactNode } from "react";
import { dateTime } from "@/lib/format";
import { cx } from "./ui";
export type Message = { id: string; kind: string; body: string; created_at: string; support_files: { id: string; name: string; mime: string }[] };
/** The messages of a ticket, oldest first. The page decides what each one is called. */
export const Conversation = ({ items, who, words }: { items: Message[]; who: (m: Message) => string; words: (m: Message) => ReactNode }) => (
  <ol aria-label="Conversation" className="space-y-4">{items.map((m) => (m.kind === "event" || !m.body) ? <li key={m.id} className="text-center text-sm text-muted">{words(m)}, {dateTime(m.created_at)}</li> : (
    <li key={m.id} className={cx("rounded-xl px-4 py-3", m.kind === "note" ? "bg-warn-tint" : m.kind === "staff" ? "bg-tint" : "bg-sunken")}>
      <p className="flex flex-wrap justify-between gap-x-4 text-sm"><span className="font-semibold">{who(m)}</span><span className="text-muted">{dateTime(m.created_at)}</span></p>
      <p className="mt-2 text-sm break-words whitespace-pre-line">{m.body}</p>
      {m.support_files.length > 0 && <ul className="mt-3 flex flex-wrap gap-3">{m.support_files.map((f) => <li key={f.id}><a href={`/api/support/${f.id}`} target="_blank" rel="noreferrer" className="text-sm font-semibold break-all text-link">
        {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
        {f.mime === "image/jpeg" && <img src={`/api/support/${f.id}`} alt="" className="mb-1 max-h-40 max-w-full rounded-lg border" />}{f.name}</a></li>)}</ul>}
    </li>))}</ol>
);
