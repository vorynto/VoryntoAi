import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { Field, Panel } from "@/components/ui";
import type { Workspace } from "@/lib/session";
import { deleteAsset, uploadAsset } from "./actions";
/** Logo and photos on the brand page. */
export async function BrandImages({ w, brand, active }: { w: Workspace; brand: string; active: boolean }) {
  const { data } = await w.db.from("brand_assets").select("id, kind, name, width, height").eq("tenant_id", w.tenant.id).eq("brand_id", brand).in("kind", ["logo", "photo"]).order("created_at", { ascending: false }).limit(200);
  const edit = active && (w.can("brands.edit") || w.can("creative.edit")); const logo = data?.find((a) => a.kind === "logo"); const photos = data?.filter((a) => a.kind === "photo") ?? []; const slug = <input type="hidden" name="slug" value={w.tenant.slug} />;
  const upload = (kind: "logo" | "photo", label: string, hint: string) => <ActionForm action={uploadAsset} resetOnOk className="space-y-3">{slug}<input type="hidden" name="brand" value={brand} /><input type="hidden" name="kind" value={kind} /><Field label={label} hint={hint} htmlFor={`${kind}-file`}><ImageInput id={`${kind}-file`} name="file" required aria-describedby={`${kind}-file-hint`} /></Field><Submit size="sm" variant="secondary" pendingLabel="Uploading…">Upload</Submit></ActionForm>;
  return (
    <Panel title="Logo and photos" description="Used in posters, posts and landing pages. Private to people with access to this brand, unless you publish them.">
      <div className="grid gap-6 sm:grid-cols-2">
        <div><p className="mb-2 text-sm font-medium">Logo</p><div className="mb-4 grid h-32 place-items-center rounded-lg border bg-white p-4 text-sm text-neutral-500">
          {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
          {logo ? <img src={`/api/assets/${logo.id}`} alt="Current logo" className="max-h-24 max-w-full" /> : "No logo yet"}</div>{edit && upload("logo", logo ? "Replace the logo" : "Add a logo", "PNG with a transparent background works best. Up to 8 MB.")}</div>
        <div><p className="mb-2 text-sm font-medium">Photos</p>{photos.length ? <ul className="mb-4 grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">{photos.map((p) => <li key={p.id}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
          <img src={`/api/assets/${p.id}`} alt={p.name} loading="lazy" className="aspect-square w-full rounded-lg border object-cover" />{edit && <ActionForm action={deleteAsset} confirm="Delete this photo?">{slug}<input type="hidden" name="asset" value={p.id} /><Submit size="sm" variant="ghost" aria-label={`Delete ${p.name}`}>Delete</Submit></ActionForm>}</li>)}</ul> : <p className="mb-4 grid h-32 place-items-center rounded-lg border border-dashed text-sm text-muted">No photos yet</p>}{edit && upload("photo", "Add a photo", "Products, people or places. Only upload pictures you have the right to use.")}</div>
      </div>
    </Panel>
  );
}
