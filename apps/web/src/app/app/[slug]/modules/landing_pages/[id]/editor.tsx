"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { LandingPage } from "@/components/landing-page";
import { Button, cx, Field, Notice, Panel, SelectField, TextField } from "@/components/ui";
import { ACTIONS, emptyItem, newSection, pageColor, SECTIONS, toAddress, type Item, type PageContent, type Section, type SectionType } from "@/lib/landing";
import { publishPage, savePage } from "../actions";

type Photo = { id: string; name: string }; type Form = { id: string; title: string; is_open: boolean };
type Props = { slug: string; page: string; version: number; name: string; address: string; content: PageContent; live: boolean; site: string; brand: { name: string; company: string; color: string | null; logo: string | null }; photos: Photo[]; forms: Form[]; crm: boolean };
type Keyed = Section & { key: number };
const ITEMS: Partial<Record<SectionType, { one: string; title: string; text?: string; note?: string; image?: boolean }>> = {
  features: { one: "point", title: "Point", text: "Details (optional)" }, products: { one: "product", title: "Name", note: "Price (optional)", text: "Details (optional)", image: true }, photos: { one: "photo", title: "What it shows", image: true },
  testimonials: { one: "comment", title: "Customer’s name", note: "Who they are (optional)", text: "What they said, word for word" }, faq: { one: "question", title: "Question", text: "Answer" },
};
const HAS_BUTTON: SectionType[] = ["hero", "text", "cta"], HAS_IMAGE: SectionType[] = ["hero", "text"], NO_TEXT: SectionType[] = ["testimonials", "faq"];
const short = (s: Section) => s.heading || s.text.slice(0, 40);

function Picture({ value, photos, onChange }: { value: string | null; photos: Photo[]; onChange: (v: string | null) => void }) {
  const [open, setOpen] = useState(false); const now = photos.find((p) => p.id === value);
  return (
    <div><p className="mb-1.5 text-sm font-medium">Picture</p><div className="flex flex-wrap items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
      {value && <img src={`/api/assets/${value}`} alt={now?.name ?? "Chosen picture"} className="size-16 rounded-lg border object-cover" />}<Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{value ? "Change picture" : "Choose a picture"}</Button>{value && <Button size="sm" variant="ghost" onClick={() => onChange(null)}>Remove picture</Button>}</div>
      {open && (photos.length ? <ul className="mt-3 grid max-h-60 grid-cols-4 gap-2 overflow-y-auto">{photos.map((p) => <li key={p.id}><button type="button" onClick={() => { onChange(p.id); setOpen(false); }} aria-label={`Use ${p.name}`} className={cx("block w-full overflow-hidden rounded-lg border", p.id === value && "ring-2 ring-brand")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
        <img src={`/api/assets/${p.id}`} alt="" loading="lazy" className="aspect-square w-full object-cover" /></button></li>)}</ul> : <p className="mt-2 text-sm text-muted">This brand has no photos yet. Add one under the editor.</p>)}</div>
  );
}

export function Editor(p: Props) {
  const router = useRouter(); const uid = useId(); const [busy, start] = useTransition();
  const [name, setName] = useState(p.name), [address, setAddress] = useState(p.address), [version, setVersion] = useState(p.version);
  const [page, setPage] = useState(p.content); const [list, setList] = useState<Keyed[]>(() => p.content.sections.map((s, key) => ({ ...s, key }))); const [next, setNext] = useState(p.content.sections.length);
  const [open, setOpen] = useState<number | null>(0), [view, setView] = useState<"edit" | "preview">("edit"), [adding, setAdding] = useState<SectionType>("features"), [real, setReal] = useState(false);
  const [dirty, setDirty] = useState(false); const [message, setMessage] = useState<{ error?: string; ok?: string }>({});
  const content: PageContent = { ...page, sections: list }; // the database drops the editor's own keys
  useEffect(() => { if (!dirty) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stop); return () => window.removeEventListener("beforeunload", stop); }, [dirty]);

  const touch = () => { setDirty(true); setMessage({}); };
  const change = (key: number, v: Partial<Section>) => { setList((l) => l.map((s) => (s.key === key ? { ...s, ...v } : s))); touch(); };
  const settings = (v: Partial<PageContent>) => { setPage((x) => ({ ...x, ...v })); touch(); };
  const swap = <T,>(a: T[], i: number, by: number) => { const b = [...a]; [b[i], b[i + by]] = [b[i + by]!, b[i]!]; return b; };
  const comments = list.some((s) => s.type === "testimonials" && s.items.length > 0); const hasForm = list.some((s) => s.type === "form");
  const save = (publish: boolean) => start(async () => {
    setMessage({}); let v = version;
    if (dirty) { const r = await savePage(p.slug, p.page, version, { name, address, content }); if ("error" in r) return setMessage(r); v = r.version; setVersion(v); setDirty(false); }
    if (publish) { const r = await publishPage(p.slug, p.page, v, real); if ("error" in r) return setMessage(r); }
    setMessage({ ok: publish ? "Published. Visitors see this version now." : p.live ? "Saved. Visitors still see the last published version." : "Saved." }); router.refresh();
  });

  const items = (s: Keyed) => { const f = ITEMS[s.type]!; const put = (i: number, v: Partial<Item>) => change(s.key, { items: s.items.map((x, k) => (k === i ? { ...x, ...v } : x)) }); const cap = f.one[0]!.toUpperCase() + f.one.slice(1); return (
    <div className="space-y-4">{s.items.map((x, i) => { const at = `${uid}-${s.key}-${i}`; return (
      <fieldset key={i} className="space-y-3 rounded-lg border p-4"><legend className="px-1 text-sm font-semibold">{cap} {i + 1}</legend>
        {f.image && <Picture value={x.image} photos={p.photos} onChange={(image) => put(i, { image })} />}
        {s.type === "testimonials" && <Field label={f.text!} htmlFor={`${at}-text`}><textarea id={`${at}-text`} rows={3} maxLength={1500} value={x.text} onChange={(e) => put(i, { text: e.target.value })} className="field" /></Field>}
        <TextField label={f.title} name="" id={`${at}-title`} maxLength={160} value={x.title} onChange={(e) => put(i, { title: e.target.value })} />
        {f.note && <TextField label={f.note} name="" id={`${at}-note`} maxLength={120} value={x.note} onChange={(e) => put(i, { note: e.target.value })} />}
        {f.text && s.type !== "testimonials" && <Field label={f.text} htmlFor={`${at}-text`}><textarea id={`${at}-text`} rows={2} maxLength={1500} value={x.text} onChange={(e) => put(i, { text: e.target.value })} className="field" /></Field>}
        <div className="flex flex-wrap gap-1"><Button size="sm" variant="ghost" disabled={i === 0} aria-label={`Move ${f.one} ${i + 1} up`} onClick={() => change(s.key, { items: swap(s.items, i, -1) })}>Up</Button><Button size="sm" variant="ghost" disabled={i === s.items.length - 1} aria-label={`Move ${f.one} ${i + 1} down`} onClick={() => change(s.key, { items: swap(s.items, i, 1) })}>Down</Button><Button size="sm" variant="ghost" aria-label={`Remove ${f.one} ${i + 1}`} onClick={() => change(s.key, { items: s.items.filter((_x, k) => k !== i) })}>Remove</Button></div>
      </fieldset>); })}
      {s.items.length < 12 && <Button size="sm" variant="secondary" onClick={() => change(s.key, { items: [...s.items, emptyItem()] })}>Add a {f.one}</Button>}</div>); };

  const fields = (s: Keyed) => { const at = `${uid}-${s.key}`; return (
    <div className="space-y-4 border-t p-4">
      <TextField label={s.type === "hero" ? "Main heading" : "Heading"} name="" id={`${at}-heading`} maxLength={160} value={s.heading} onChange={(e) => change(s.key, { heading: e.target.value })} />
      {!NO_TEXT.includes(s.type) && <Field label="Text" htmlFor={`${at}-text`}><textarea id={`${at}-text`} rows={s.type === "text" ? 6 : 3} maxLength={4000} value={s.text} onChange={(e) => change(s.key, { text: e.target.value })} className="field" /></Field>}
      {HAS_IMAGE.includes(s.type) && <Picture value={s.image} photos={p.photos} onChange={(image) => change(s.key, { image })} />}
      {ITEMS[s.type] && items(s)}
      {s.type === "form" && (p.forms.length ? <SelectField label="Enquiry form" name="" id={`${at}-form`} value={s.form ?? ""} placeholder="Choose a form" onChange={(e) => change(s.key, { form: e.target.value || null })} options={p.forms.map((f) => ({ value: f.id, label: f.is_open ? f.title : `${f.title} (closed)` }))} hint={p.crm ? <Link href={`/app/${p.slug}/modules/crm/forms`} className="font-semibold text-link">Edit your forms</Link> : undefined} />
        : <Notice tone="warn">{p.crm ? <>This brand has no enquiry form yet. <Link href={`/app/${p.slug}/modules/crm/forms`} className="font-semibold underline">Make one</Link>, then come back.</> : "Enquiry forms come with the lead module, which your plan doesn’t include. Use a call or WhatsApp button instead, and remove this section."}</Notice>)}
      {HAS_BUTTON.includes(s.type) && <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Button" name="" id={`${at}-action`} value={s.action} onChange={(e) => change(s.key, { action: e.target.value as Section["action"], target: "" })} options={Object.entries(ACTIONS).map(([value, label]) => ({ value, label }))} />
        {s.action !== "none" && <TextField label="Words on the button" name="" id={`${at}-button`} maxLength={40} value={s.button} onChange={(e) => change(s.key, { button: e.target.value })} />}
        {s.action === "link" && <TextField label="Web address" name="" id={`${at}-target`} type="url" maxLength={500} placeholder="https://" value={s.target} onChange={(e) => change(s.key, { target: e.target.value })} />}
        {(s.action === "call" || s.action === "whatsapp") && <TextField label="Phone number" name="" id={`${at}-target`} type="tel" maxLength={30} value={s.target} onChange={(e) => change(s.key, { target: e.target.value })} />}
        {s.action === "form" && !hasForm && <p className="text-sm text-warn sm:col-span-2">Add an enquiry form section, or this button has nowhere to go.</p>}</div>}
    </div>); };

  return (
    <div data-wide>
      <div className="sticky top-[61px] z-10 md:top-[72px] mb-5 space-y-3 border-b bg-bg py-3"><div className="flex flex-wrap items-center gap-3"><Button onClick={() => save(false)} variant="secondary" disabled={busy || !dirty}>{busy ? "Working…" : "Save draft"}</Button><Button onClick={() => save(true)} disabled={busy}>{p.live ? "Publish changes" : "Publish"}</Button><span className="text-sm text-muted" aria-live="polite">{dirty ? "Unsaved changes" : ""}</span>
        <div className="ml-auto flex gap-1 lg:hidden">{(["edit", "preview"] as const).map((v) => <Button key={v} size="sm" variant={view === v ? "secondary" : "ghost"} aria-pressed={view === v} onClick={() => setView(v)}>{v === "edit" ? "Edit" : "Preview"}</Button>)}</div></div>
        {comments && <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} className="mt-0.5 size-4 shrink-0" />The customer comments are real, and these customers agreed to be quoted.</label>}
        {message.error && <Notice tone="danger">{message.error}</Notice>}{message.ok && <Notice>{message.ok}</Notice>}</div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={cx("space-y-5", view === "preview" && "hidden lg:block")}>
          <ol className="space-y-3">{list.map((s, i) => { const label = `${SECTIONS[s.type]}${short(s) ? `: ${short(s)}` : ""}`; return (
            <li key={s.key} className="rounded-xl border bg-surface"><div className="flex items-center gap-1 p-2"><button type="button" aria-expanded={open === s.key} onClick={() => setOpen(open === s.key ? null : s.key)} className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left hover:bg-sunken"><span className="block text-sm font-semibold">{SECTIONS[s.type]}</span><span className="block truncate text-sm text-muted">{short(s) || "Empty"}</span></button>
              <Button size="sm" variant="ghost" className="px-2" disabled={i === 0} aria-label={`Move ${label} up`} onClick={() => { setList(swap(list, i, -1)); touch(); }}>↑</Button><Button size="sm" variant="ghost" className="px-2" disabled={i === list.length - 1} aria-label={`Move ${label} down`} onClick={() => { setList(swap(list, i, 1)); touch(); }}>↓</Button><Button size="sm" variant="ghost" className="px-2" disabled={list.length === 1} aria-label={`Remove ${label}`} onClick={() => { if (short(s) && !window.confirm(`Remove “${short(s)}”?`)) return; setList(list.filter((x) => x.key !== s.key)); touch(); }}>✕</Button></div>{open === s.key && fields(s)}</li>); })}</ol>
          {list.length < 20 && <div className="flex items-end gap-3"><div className="min-w-0 flex-1"><SelectField label="Add a section" name="" id={`${uid}-add`} value={adding} onChange={(e) => setAdding(e.target.value as SectionType)} options={Object.entries(SECTIONS).filter(([k]) => k !== "form" || !hasForm).map(([value, label]) => ({ value, label }))} /></div><Button variant="secondary" onClick={() => { const type = adding === "form" && hasForm ? "features" : adding; setList([...list, { ...newSection(type, type === "form" ? { form: p.forms.find((f) => f.is_open)?.id ?? null } : {}), key: next }]); setOpen(next); setNext(next + 1); if (type === "form") setAdding("features"); touch(); }}>Add section</Button></div>}
          <Panel title="Page settings"><div className="space-y-4">
            <TextField label="Page name" name="" id={`${uid}-name`} maxLength={120} value={name} onChange={(e) => { setName(e.target.value); touch(); }} hint="For your team, and the campaign name on leads that come without one." />
            <TextField label="Address" name="" id={`${uid}-address`} maxLength={60} value={address} disabled={p.live} onChange={(e) => { setAddress(e.target.value); touch(); }} onBlur={() => setAddress(toAddress(address))} hint={p.live ? "Take the page offline to change this." : <span className="break-all">{p.site}/p/{address}</span>} />
            <TextField label="WhatsApp number for a chat button (optional)" name="" id={`${uid}-wa`} type="tel" maxLength={30} value={page.whatsapp} onChange={(e) => settings({ whatsapp: e.target.value })} hint="Stays in the corner of the page." /><TextField label="Phone number at the top (optional)" name="" id={`${uid}-phone`} type="tel" maxLength={30} value={page.phone} onChange={(e) => settings({ phone: e.target.value })} />
            <Field label="Colour" htmlFor={`${uid}-color`} hint={page.color ? undefined : "Your brand’s main colour."}><div className="flex items-center gap-3"><input id={`${uid}-color`} type="color" value={pageColor(page.color, p.brand.color)} onChange={(e) => settings({ color: e.target.value })} className="h-10 w-20 rounded border" />{page.color && <Button size="sm" variant="ghost" onClick={() => settings({ color: "" })}>Use the brand colour</Button>}</div></Field>
          </div></Panel>
          <Panel title="Search and sharing"><div className="space-y-4">
            <TextField label="Title" name="" id={`${uid}-title`} maxLength={120} value={page.title} onChange={(e) => settings({ title: e.target.value })} hint="Shown in browser tabs, shared links and search results. Left empty, your main heading is used." />
            <Field label="Description" htmlFor={`${uid}-description`} hint="One or two sentences. About 150 characters usually fit."><textarea id={`${uid}-description`} rows={2} maxLength={300} value={page.description} onChange={(e) => settings({ description: e.target.value })} className="field" /></Field>
            <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" checked={page.index} onChange={(e) => settings({ index: e.target.checked })} className="mt-0.5 size-4 shrink-0" /><span>Let search engines list this page<span className="block text-muted">They decide whether and when. Leave it off for pages meant only for ads.</span></span></label>
          </div></Panel>
        </div>
        <section aria-label="Preview" className={cx("lg:sticky lg:top-44", view === "edit" && "hidden lg:block")}><div className="max-h-[calc(100dvh-13rem)] overflow-y-auto rounded-xl border" tabIndex={0} role="group" aria-label="Scrollable preview"><div inert>
          <LandingPage content={content} brand={p.brand} picture={(id) => `/api/assets/${id}`} form={<div className="space-y-4" aria-hidden="true">{["Your name", "Phone", "Message (optional)"].map((l) => <div key={l}><p className="mb-1.5 text-sm font-medium">{l}</p><div className="field h-11" /></div>)}<div className="rounded-lg bg-action px-6 py-3 text-center font-semibold text-on-action">Send enquiry</div></div>} /></div></div></section>
      </div>
    </div>
  );
}
