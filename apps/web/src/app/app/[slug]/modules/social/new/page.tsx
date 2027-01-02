import Link from "next/link";
import { notFound } from "next/navigation";
import { briefSchema } from "@vorynto/poster/model";
import { PageHeader } from "@/components/ui";
import { isDay, suggestTime } from "@/lib/calendar";
import { asBrief, ideaFrom } from "@/lib/playbook";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { PostFormFor } from "../form-data";
import type { Initial } from "../post-form";
export const metadata = { title: "New post" };
export default async function NewPost({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string; poster?: string; idea?: string }> }) {
  const w = await getWorkspace((await params).slug); const q = await searchParams; if (!w.feature("module.social")?.has_access || !w.can("social.edit")) notFound();
  const initial: Initial = { at: isDay(q.date) ? suggestTime(q.date) : undefined };
  const idea = await ideaFrom(w.db, q.idea, ["content"]); if (idea) Object.assign(initial, { title: idea.title, brief: { message: asBrief(idea) } });
  if (UUID.test(q.poster ?? "")) {
    // Start from an approved poster: same brand, same brief, same exact details.
    const { data: d } = await w.db.from("designs").select("id, name, brand_id, brief").eq("id", q.poster!).eq("tenant_id", w.tenant.id).not("approved_version_id", "is", null).neq("status", "archived").maybeSingle(); const b = briefSchema.safeParse(d?.brief);
    if (d) Object.assign(initial, { brand: d.brand_id, title: d.name, picture: { design: d.id, asset: null }, brief: b.success ? { message: b.data.message, objective: b.data.objective, language: b.data.language, audience: b.data.audience, offer: b.data.offer, when: b.data.when, where: b.data.where, phone: b.data.phone, website: b.data.website } : undefined });
  }
  return <><Link href={`/app/${w.tenant.slug}/modules/social`} className="text-sm font-semibold text-link">Calendar</Link><div className="mt-2"><PageHeader title="New post" /></div><PostFormFor w={w} initial={initial} /></>;
}
