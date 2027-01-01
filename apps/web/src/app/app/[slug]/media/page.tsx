import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, cx, Empty, Meter, PageHeader, Panel, TextField } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { quantity } from "@/lib/format";
import { isKind, KINDS, rightsNote, size, type Kind } from "@/lib/media";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { activeBrands } from "../tasks/data";
import { deleteFolder, saveFolder } from "./actions";
import { canChange, canSee } from "./data";
import { Uploader } from "./uploader";
export const metadata = { title: "Media library" };
type Search = { q?: string; kind?: string; brand?: string; folder?: string; tag?: string; page?: string };
const EACH = 48;
export default async function Media({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const w = await getWorkspace((await params).slug); if (!canSee(w)) notFound(); const s = await searchParams; const base = `/app/${w.tenant.slug}/media`; const today = indiaDay(new Date());
  // The rest of the filter syntax is punctuation, so it is taken out of what people type.
  const q = (s.q ?? "").replace(/[%_\\"(),{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80), tag = (s.tag ?? "").slice(0, 40), kind = isKind(s.kind) ? s.kind : "", brand = UUID.test(s.brand ?? "") ? s.brand! : "", folder = UUID.test(s.folder ?? "") ? s.folder! : ""; const page = Math.min(1000, Math.max(1, Number.parseInt(s.page ?? "1", 10) || 1));
  const link = (o: Search) => { const p = new URLSearchParams(Object.entries({ q, kind, brand, folder, tag, ...o }).filter((e): e is [string, string] => Boolean(e[1]))); return p.size ? `${base}?${p}` : base; };
  let x = w.db.from("brand_assets").select("id, kind, name, bytes, about, tags, rights, rights_until, brands(name)", { count: "exact" }).eq("tenant_id", w.tenant.id).eq("status", "ready").order("created_at", { ascending: false }).order("id").range((page - 1) * EACH, page * EACH - 1);
  if (kind) x = x.eq("kind", kind); if (brand) x = x.eq("brand_id", brand); if (folder) x = x.eq("folder_id", folder); if (tag) x = x.contains("tags", [tag]); if (q) x = x.or(`name.ilike."%${q}%",about.ilike."%${q}%",tags.cs.{"${q.toLowerCase()}"}`);
  const [files, folders, brands] = await Promise.all([x, w.db.from("media_folders").select("id, name, brand_id").eq("tenant_id", w.tenant.id).order("name"), activeBrands(w)]);
  if (folders.error?.code === "PGRST205") return <><PageHeader title="Media library" /><Empty title="Opening soon">The media library is being set up. Your photos and logos are still on each brand’s page.</Empty></>; // until the database update is in
  const failed = files.error?.code === "PGRST103" ? null : (files.error ?? folders.error); if (failed) throw new Error(failed.message);
  const list = files.data ?? [], total = files.count ?? 0, storage = w.feature("storage_mb"), edit = canChange(w), here = brand || (brands.length === 1 ? brands[0]!.id : ""), own = folders.data!.filter((f) => !here || f.brand_id === here), current = folders.data!.find((f) => f.id === folder); const many = brands.length > 1; const filtered = Boolean(q || kind || brand || folder || tag);
  const pill = (o: Search, on: boolean, text: string) => <Link key={text + JSON.stringify(o)} href={link(o)} aria-current={on ? "true" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{text}</Link>;
  return (
    <div data-wide><PageHeader title="Media library" description="Your brands’ photos, logos, videos, sounds and documents, private to your team." />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          <form action={base} role="search" className="mb-4 flex gap-2">{Object.entries({ kind, brand, folder, tag }).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}<input type="search" name="q" defaultValue={q} aria-label="Search files" placeholder="Name, description or tag" maxLength={80} className="field" /><Submit variant="secondary">Search</Submit></form>
          <div className="mb-5 space-y-1.5"><nav aria-label="Kind" className="flex flex-wrap gap-1.5">{pill({ kind: "" }, !kind, "Everything")}{(Object.keys(KINDS) as Kind[]).map((k) => pill({ kind: k }, kind === k, KINDS[k]))}</nav>
            {many && <nav aria-label="Brand" className="flex flex-wrap gap-1.5">{pill({ brand: "", folder: "" }, !brand, "All brands")}{brands.map((b) => pill({ brand: b.id, folder: "" }, brand === b.id, b.name))}</nav>}
            {own.length > 0 && <nav aria-label="Folder" className="flex flex-wrap gap-1.5">{pill({ folder: "" }, !folder, "All folders")}{own.map((f) => pill({ folder: f.id }, folder === f.id, f.name))}</nav>}
            {tag && <p className="text-sm">Tagged “{tag}”. <Link href={link({ tag: "" })} className="font-semibold text-link">Show all tags</Link></p>}</div>
          {list.length ? <ul aria-label="Files" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{list.map((f) => { const r = rightsNote(f.rights, f.rights_until, today); return (
            <li key={f.id} className="min-w-0"><Link href={`${base}/${f.id}`} className="block h-full overflow-hidden rounded-xl border bg-surface hover:border-brand">
              <span className={cx("grid aspect-[4/3] place-items-center overflow-hidden border-b text-sm font-semibold", f.kind === "logo" ? "bg-white p-4" : "bg-sunken text-muted")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
                {f.kind === "photo" || f.kind === "logo" ? <img src={`/api/assets/${f.id}?small=1`} alt="" loading="lazy" className={f.kind === "logo" ? "max-h-full max-w-full object-contain" : "size-full object-cover"} /> : { video: "Video", audio: "Sound", document: "Document" }[f.kind]}</span>
              <span className="block space-y-1 p-3"><span className="block truncate text-sm font-semibold">{f.name}</span><span className="block truncate text-xs text-muted">{size(f.bytes)}{many && f.brands && `, ${f.brands.name}`}</span>{r && f.kind !== "logo" && <Badge tone={r.late ? "danger" : "neutral"}>{r.text}</Badge>}</span></Link></li>); })}</ul>
            : <Empty title={filtered || page > 1 ? "Nothing matches" : "No files yet"}>{filtered || page > 1 ? <Link href={base} className="font-semibold text-link">Show everything</Link> : edit ? "Add your first photos, videos or documents." : "Someone who works on designs can add some."}</Empty>}
          {(page > 1 || total > page * EACH) && <nav aria-label="More files" className="mt-5 flex items-center justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={link({ page: page > 2 ? String(page - 1) : "" })}>Newer</ButtonLink> : <span />}{total > page * EACH && <ButtonLink variant="secondary" size="sm" href={link({ page: String(page + 1) })}>Older</ButtonLink>}</nav>}
        </div>
        <div className="space-y-5">
          {edit && <Panel title="Add files">{brands.length ? <Uploader key={`${here}${folder}`} slug={w.tenant.slug} brands={brands} folders={folders.data!} brand={current?.brand_id ?? here} folder={folder} /> : <Empty title="Add a brand first"><ButtonLink size="sm" href={`/app/${w.tenant.slug}/brands`}>Open brands</ButtonLink></Empty>}<p className="mt-4 text-sm text-muted">Logos are added on each brand’s page.</p></Panel>}
          {storage && <Panel title="Storage"><p className="mb-2 text-sm">{quantity(storage.consumed, "MB")} used{storage.is_unlimited ? "" : ` of ${quantity(storage.limit_value ?? 0, "MB")}`}</p>{!storage.is_unlimited && <Meter used={storage.consumed} limit={storage.limit_value ?? 0} label="Storage used" />}</Panel>}
          {edit && here && <Panel title="Folders"><ActionForm action={saveFolder} resetOnOk className="space-y-3"><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="brand" value={here} /><TextField label="New folder" name="name" id="new-folder" required maxLength={60} /><Submit size="sm" variant="secondary">Add folder</Submit></ActionForm>
            {current && <div className="mt-5 space-y-3 border-t pt-5"><ActionForm action={saveFolder} className="space-y-3"><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="brand" value={current.brand_id} /><input type="hidden" name="folder" value={current.id} /><TextField label="Rename this folder" name="name" id="folder-name" required maxLength={60} defaultValue={current.name} /><Submit size="sm" variant="secondary">Rename</Submit></ActionForm>
              <ActionForm action={deleteFolder} confirm="Remove this folder? Its files stay in the library."><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="folder" value={current.id} /><Submit size="sm" variant="danger">Remove folder</Submit></ActionForm></div>}</Panel>}
        </div>
      </div></div>
  );
}
