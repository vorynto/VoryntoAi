import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ButtonLink, Empty, Panel } from "@/components/ui";
import type { Workspace } from "@/lib/session";
import { BriefForm } from "./brief-form";
export type AiStatus = { worker_online: boolean; allow_external: boolean; external_offered: boolean; ai_ready: boolean };
export async function aiStatus(w: Workspace) { const { data, error } = await w.db.rpc("get_ai_status", { p_tenant: w.tenant.id }); if (error) throw new Error(error.message); return data as AiStatus; }
/** Loads what the brief form needs, for a new poster or a new round on an existing one. */
export async function Brief({ w, initial, idea }: { w: Workspace; idea?: React.ComponentProps<typeof BriefForm>["idea"]; initial?: React.ComponentProps<typeof BriefForm>["initial"] }) {
  const slug = w.tenant.slug; const quota = w.feature("poster_generations");
  const [{ data: brands }, { data: assets }, ai] = await Promise.all([
    w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"),
    w.db.from("brand_assets").select("id, brand_id, kind, name").eq("tenant_id", w.tenant.id).in("kind", ["logo", "photo"]).order("created_at", { ascending: false }).limit(500), aiStatus(w),
  ]);
  const list = (brands ?? []).filter((b) => !initial || b.id === initial.brand).map((b) => ({ ...b, hasLogo: Boolean(assets?.some((a) => a.brand_id === b.id && a.kind === "logo")), photos: (assets ?? []).filter((a) => a.brand_id === b.id && a.kind === "photo").map(({ id, name }) => ({ id, name })) }));
  if (!list.length) return <Panel><Empty title={initial ? "This brand is archived" : "Add a brand first"}>{initial ? "Restore it to make new designs." : "Posters use a brand’s name, colours and logo."}<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel>;
  const blocked = quota && !quota.can_consume ? (quota.state === "limit_reached" ? "You’ve used all the posters in your plan this month." : "Your subscription doesn’t currently allow new posters.") : undefined;
  return (
    <>
      <BriefForm slug={slug} brands={list} initial={initial} idea={idea} requestKey={randomUUID()} blocked={blocked}
        ai={ai.ai_ready ? "AI writes the headline and supporting text, then the layouts are built from your brand." : "AI copywriting isn’t switched on, so the designs use your own words."} />
      {!ai.ai_ready && ai.external_offered && !ai.allow_external && <p className="mt-4 text-sm text-muted">{w.can("settings.manage") ? <>Your company hasn’t allowed outside AI providers. <Link href={`/app/${slug}/settings#ai`} className="text-link underline">Review the setting</Link></> : "Your company hasn’t allowed outside AI providers. An administrator can change this in Settings."}</p>}
    </>
  );
}
