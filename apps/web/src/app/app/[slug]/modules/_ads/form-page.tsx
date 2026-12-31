import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adBriefSchema, type AdPlatform } from "@vorynto/poster/ads";
import { ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { AD_SITES, adDays } from "@/lib/ads";
import { indiaDay } from "@/lib/calendar";
import { fromPaise } from "@/lib/leads";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { aiStatus } from "../poster_design/brief";
import { getPlan, OPEN } from "./data";
import { AdForm, type AdInitial } from "./form";
const add = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
/** A new plan, a copy of an old one, or the settings of one being worked on. */
export async function AdFormPage({ slug, platform, edit, from }: { slug: string; platform: AdPlatform; edit?: string; from?: string }) {
  const w = await getWorkspace(slug); if (!w.feature(`module.${platform}`)?.has_access || !w.can(`${platform}.manage`)) notFound();
  const source = edit ?? (UUID.test(from ?? "") ? from : undefined); const old = source ? (await getPlan(slug, platform, source)).p : null; if (edit && !OPEN.includes(old!.status)) notFound(); const today = indiaDay(new Date()), base = `/app/${slug}/modules/${platform}`;
  const [{ data: brands, error }, posters, ai] = await Promise.all([w.db.from("brands").select("id, name, website").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"), w.db.from("designs").select("id, name, brand_id").eq("tenant_id", w.tenant.id).neq("status", "archived").not("approved_version_id", "is", null).order("updated_at", { ascending: false }).limit(200), aiStatus(w)]);
  if (error ?? posters.error) throw new Error((error ?? posters.error)!.message);
  const list = brands!.filter((b) => !edit || b.id === old!.brand_id).map((b) => ({ ...b, posters: posters.data!.filter((p) => p.brand_id === b.id) })); const credits = w.feature("ai_credits"), brief = adBriefSchema.safeParse(old?.brief);
  const initial: AdInitial = old ? { ...(edit ? { plan: old.id, revision: old.revision, approved: ["approved", "in_review"].includes(old.status) } : {}), brand: list.some((b) => b.id === old.brand_id) ? old.brand_id : undefined, name: edit ? old.name : `${old.name.slice(0, 113)} (copy)`, goal: old.goal, url: old.url, daily: fromPaise(old.daily_budget_minor), target: fromPaise(old.target_cost_minor),
    from: edit ? old.from_day : today, to: edit ? old.to_day : add(today, adDays(old.from_day, old.to_day) - 1), details: old.details as AdInitial["details"], brief: brief.success ? brief.data : undefined, design: old.design_id } : { from: today, to: add(today, 13) };
  const blocked = credits?.can_consume ? undefined : credits?.state === "limit_reached" ? "You’ve used all the AI credits in your plan this month. You can still use your own words." : "Your plan doesn’t include AI writing. You can still use your own words.";
  return <><Link href={edit ? `${base}/${edit}` : base} className="text-sm font-semibold text-link">{edit ? old!.name : AD_SITES[platform].name}</Link><div className="mt-2"><PageHeader title={edit ? "Change the plan" : `Plan ${platform === "meta_ads" ? "a Meta ad" : "a Google ad"}`} description={edit ? undefined : platform === "meta_ads" ? "For Facebook and Instagram." : "For people searching on Google."} /></div>
    {list.length ? <AdForm slug={slug} platform={platform} brands={list} initial={initial} requestKey={randomUUID()} ai={{ ready: ai.ai_ready, blocked }} /> : <Panel><Empty title={edit ? "This brand is archived" : "Add a brand first"}>{edit ? "Restore it to change this plan." : "Ads are written for a brand, in its tone of voice."}<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel>}</>;
}
