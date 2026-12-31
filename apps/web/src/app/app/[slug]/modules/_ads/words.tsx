"use client";
import { useState } from "react";
import { AD_LIMITS, adProblems, lines, type AdContent, type AdPlatform } from "@vorynto/poster/ads";
import { ActionForm, Submit } from "@/components/form";
import { cx, Field } from "@/components/ui";
import { saveAdWords } from "./actions";
/** The words, with the lengths counted as they type. Google's limits stop a plan from being sent; Meta's are advice. */
export function Words({ slug, plan, revision, platform, content, url, approved }: { slug: string; plan: string; revision: string; platform: AdPlatform; content: AdContent; url: string; approved: boolean }) {
  const l = AD_LIMITS[platform], google = platform === "google_ads"; const [v, setV] = useState({ headlines: content.headlines.join("\n"), texts: Array.from({ length: l.texts }, (_, i) => content.texts[i] ?? ""), keywords: content.keywords.join("\n"), negatives: content.negatives.join("\n") });
  const heads = lines(v.headlines), left = adProblems(platform, { headlines: heads, texts: v.texts.map((t) => t.trim()).filter(Boolean), keywords: lines(v.keywords), negatives: [] }, url); const long = heads.filter((h) => h.length > l.headline); const what = google ? "Description" : "Text";
  return (
    <ActionForm action={saveAdWords} className="space-y-5"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="plan" value={plan} /><input type="hidden" name="revision" value={revision} />
      <Field label="Headlines" hint={google ? `One on each line. Google needs 3, takes 15, and mixes them in any order. Up to ${l.headline} characters each.` : `One on each line, up to ${l.headlines}. Past about ${l.headline} characters, Facebook usually cuts them.`} htmlFor="headlines"><textarea id="headlines" name="headlines" rows={google ? 10 : 4} value={v.headlines} onChange={(e) => setV({ ...v, headlines: e.target.value })} aria-describedby="headlines-hint" className="field" /></Field>
      {long.length > 0 && <ul className={cx("-mt-3 space-y-1 text-sm", google ? "text-danger" : "text-warn")}>{long.map((h) => <li key={h} className="break-words">“{h}” is {h.length} characters.</li>)}</ul>}
      {v.texts.map((t, i) => { const n = t.trim().length, over = n > l.text; return <Field key={i} label={`${what} ${i + 1}${i >= l.needs.texts ? " (optional)" : ""}`} hint={<span className={over ? (google ? "text-danger" : "text-warn") : undefined}>{n} of {l.text} characters{google ? "" : over ? ". Facebook will hide the end behind “See more”." : ""}</span>} htmlFor={`text-${i}`}><textarea id={`text-${i}`} name="text" rows={google ? 2 : 4} maxLength={2000} value={t} onChange={(e) => setV({ ...v, texts: v.texts.map((x, j) => (j === i ? e.target.value : x)) })} aria-describedby={`text-${i}-hint`} className="field" /></Field>; })}
      {google && <><Field label="Searches to appear for" hint={<>One on each line. Put &quot;quotation marks&quot; around words that must be part of the meaning, or [brackets] for that search only. With neither, Google shows your ad more widely.</>} htmlFor="keywords"><textarea id="keywords" name="keywords" rows={8} value={v.keywords} onChange={(e) => setV({ ...v, keywords: e.target.value })} aria-describedby="keywords-hint" className="field" /></Field>
        <Field label="Searches to avoid (optional)" hint="One on each line, such as jobs or free." htmlFor="negatives"><textarea id="negatives" name="negatives" rows={4} value={v.negatives} onChange={(e) => setV({ ...v, negatives: e.target.value })} aria-describedby="negatives-hint" className="field" /></Field></>}
      {left.length > 0 && <div className="rounded-lg bg-sunken px-4 py-3 text-sm"><p className="font-semibold">Before it can go for approval</p><ul className="mt-1 list-disc space-y-0.5 pl-5">{left.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      <div className="flex flex-wrap items-center gap-3"><Submit variant="secondary" pendingLabel="Saving…">Save the words</Submit>{approved && <p className="text-sm text-muted">Changing them means the plan has to be approved again.</p>}</div>
    </ActionForm>
  );
}
