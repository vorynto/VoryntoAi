"use client";
import { useRef, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Button, Field } from "@/components/ui";
import { sendReply } from "../actions";
/** The reply box. Suggestions and quick replies are put in it to be read and changed, never sent by themselves. */
export function Composer({ slug, chat, seen, token, draft, quick }: { slug: string; chat: string; seen: number; token: string; draft: string; quick: { id: string; title: string; body: string }[] }) {
  const box = useRef<HTMLTextAreaElement>(null); const [ai, setAi] = useState(false);
  const put = (text: string, fromAi: boolean) => { const b = box.current; if (!b) return; b.value = text; b.focus(); setAi(fromAi); };
  return (
    <ActionForm action={sendReply} className="mt-6 space-y-4 border-t pt-5"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="chat" value={chat} /><input type="hidden" name="seen" value={seen} /><input type="hidden" name="key" value={token} /><input type="hidden" name="with_ai" value={ai ? "yes" : ""} />
      {draft && <div className="rounded-lg bg-tint px-4 py-3 text-sm"><p className="font-semibold">Suggested reply</p><p className="mt-1 break-words whitespace-pre-line">{draft}</p><div className="mt-2 -ml-3"><Button size="sm" variant="ghost" onClick={() => put(draft, true)}>Use this</Button></div></div>}
      <Field label="Your reply" htmlFor="reply"><textarea ref={box} id="reply" name="body" rows={3} required maxLength={4000} className="field" onInput={(e) => { if (!e.currentTarget.value.trim()) setAi(false); }} /></Field>
      <div className="flex flex-wrap items-center justify-between gap-3">{quick.length > 0 ? <select aria-label="Quick replies" className="field max-w-56" value="" onChange={(e) => { const q = quick.find((x) => x.id === e.target.value); if (q) put(q.body, false); }}><option value="">Quick replies</option>{quick.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}</select> : <span />}<Submit pendingLabel="Sending…">Send reply</Submit></div>
    </ActionForm>
  );
}
