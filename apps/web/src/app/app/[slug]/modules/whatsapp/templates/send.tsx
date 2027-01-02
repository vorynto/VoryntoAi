"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { SelectField, TextField } from "@/components/ui";
import { blanks, fillTemplate } from "@/lib/whatsapp";
import { sendTemplate } from "../actions";
type Template = { id: string; title: string; body: string; footer: string; samples: string[]; practice: boolean };
/** Pick an approved template, fill in its blanks, read it, send it. */
export function SendTemplate({ slug, chat, lead, name, token, templates }: { slug: string; chat?: string; lead?: string; name: string; token: string; templates: Template[] }) {
  const [id, setId] = useState(templates[0]!.id), [values, setValues] = useState<Record<string, string[]>>({}); const t = templates.find((x) => x.id === id) ?? templates[0]!, n = blanks(t.body), mine = values[t.id] ?? n.map((_, i) => (i === 0 ? name : ""));
  return <ActionForm action={sendTemplate} className="space-y-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={token} />{chat && <input type="hidden" name="chat" value={chat} />}{lead && <input type="hidden" name="lead" value={lead} />}
    <SelectField label="Template" name="template" value={t.id} onChange={(e) => setId(e.target.value)} options={templates.map((x) => ({ value: x.id, label: x.practice && lead ? `${x.title} (practice)` : x.title }))} />
    {n.map((b, i) => <TextField key={`${t.id}-${b}`} id={`blank-${b}`} label={`Blank ${b}`} name="value" required maxLength={200} value={mine[i] ?? ""} hint={t.samples[i] && `For example: ${t.samples[i]}`} onChange={(e) => setValues({ ...values, [t.id]: n.map((_, k) => (k === i ? e.target.value : (mine[k] ?? ""))) })} />)}
    <div><p className="text-sm font-medium">What they’ll get</p><div className="mt-1.5 rounded-xl bg-tint px-4 py-3 text-sm break-words whitespace-pre-line">{fillTemplate(t.body, mine)}{t.footer && <span className="mt-2 block text-muted">{t.footer}</span>}</div></div>
    {t.practice && lead && <p className="text-sm text-muted">This is practice. Nothing is sent to them.</p>}<Submit pendingLabel="Sending…">{t.practice && lead ? "Practise sending" : "Send template"}</Submit></ActionForm>;
}
