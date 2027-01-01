"use client";
import { ActionForm, Submit } from "@/components/form";
import { Field } from "@/components/ui";
import { decide } from "./actions";
export function Decision({ slug, approval, kind = "design" }: { slug: string; approval: string; kind?: "design" | "post" | "ad" | "video" | "email" }) {
  return (
    <ActionForm action={decide} className="space-y-3"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="approval" value={approval} /><input type="hidden" name="kind" value={kind} />
      <Field label="Note" hint="Needed if you’re asking for changes." htmlFor={`note-${approval}`}><textarea id={`note-${approval}`} name="note" rows={2} maxLength={1000} aria-describedby={`note-${approval}-hint`} className="field" /></Field>
      <div className="flex flex-wrap gap-2"><Submit size="sm" name="decision" value="approve">Approve</Submit><Submit size="sm" variant="secondary" name="decision" value="changes">Ask for changes</Submit></div>
    </ActionForm>
  );
}
