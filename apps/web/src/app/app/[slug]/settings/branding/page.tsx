/* eslint-disable @next/next/no-img-element -- a private picture, shown only to people in the workspace */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { Notice, PageHeader, Panel, TextField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { saveLook } from "../../../actions";
export const metadata = { title: "Your own branding" };
export default async function Branding({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await getWorkspace(slug); if (!w.can("settings.manage")) notFound(); const has = w.feature("white_label")?.has_access;
  const { data: look, error } = await w.db.from("tenant_looks").select("name, colour, logo_path, is_on").eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); const logo = look?.logo_path && `/api/looks/${w.tenant.id}?v=${look.logo_path.slice(-12, -4)}`;
  return (
    <div className="max-w-3xl"><Link href={`/app/${slug}/settings`} className="text-sm font-semibold text-link">Settings</Link><div className="mt-2"><PageHeader title="Your own branding" description="Your team sees your name, logo and colour instead of ours." /></div>
      {!has ? <Notice title="Not in your plan">White labelling isn’t part of your plan.{look && " Your settings are kept."} <Link href={`/app/${slug}/billing`} className="font-semibold underline">See plans</Link></Notice> : <Panel>
        <ActionForm action={saveLook} className="space-y-5"><input type="hidden" name="slug" value={slug} />
          <TextField label="Name" name="name" required minLength={2} maxLength={40} defaultValue={look?.name ?? w.tenant.name.slice(0, 40)} hint="Shown in the menu and on emails to your team." />
          <div><label htmlFor="colour" className="mb-1.5 block text-sm font-medium">Colour</label><input id="colour" name="colour" type="color" defaultValue={look?.colour ?? "#14b8a6"} className="h-11 w-20 rounded-lg border bg-surface p-1" aria-describedby="colour-hint" /><p id="colour-hint" className="mt-1.5 text-sm text-muted">For buttons and links. We adjust it a little when it would be hard to read.</p></div>
          <div>{logo && <div className="mb-3 flex flex-wrap items-center gap-4"><span className="inline-block rounded-lg border bg-white p-2.5"><img src={logo} alt="Your logo" className="h-10 max-w-48 object-contain" /></span><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="no_logo" className="size-4" />Remove this logo</label></div>}<label htmlFor="logo" className="mb-1.5 block text-sm font-medium">{logo ? "New logo" : "Logo"} (optional)</label><ImageInput id="logo" name="logo" aria-describedby="logo-hint" /><p id="logo-hint" className="mt-1.5 text-sm text-muted">PNG, JPEG or WebP. It’s shown on white. Without one, the name is shown.</p></div>
          <label className="flex items-center gap-2.5 text-sm font-medium"><input type="checkbox" name="on" defaultChecked={look?.is_on ?? true} className="size-4" />Show it to everyone in this workspace</label>
          <Submit>Save</Submit></ActionForm></Panel>}
      <p className="mt-5 max-w-prose text-sm text-muted">The sign-in page, the web address, and bills and invoices stay under our name.</p></div>
  );
}
