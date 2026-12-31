import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { aiStatus } from "../../poster_design/brief";
import { getMedia } from "../data";
import { NewVideo } from "./form";
export const metadata = { title: "New video" };
export default async function NewVideoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug), f = w.feature("module.video_studio"); if (!f?.has_access || f.release_status === "in_development" || !w.can("video.edit")) notFound();
  const [{ data: brands, error }, media, ai] = await Promise.all([w.db.from("brands").select("id, name, website").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"), getMedia(w), aiStatus(w)]); if (error) throw new Error(error.message);
  const list = brands.map((b) => ({ id: b.id, name: b.name, website: b.website?.replace(/^https?:\/\/(www\.)?|\/$/g, "") ?? "", photos: media.filter((m) => m.brand_id === b.id && m.kind === "photo").slice(0, 60) })); const credits = w.feature("ai_credits");
  const blocked = credits?.can_consume ? undefined : credits?.state === "limit_reached" ? "You’ve used all the AI credits in your plan this month. You can still use your own words." : "Your plan doesn’t include AI writing. You can still use your own words.";
  return <><Link href={`/app/${slug}/modules/video_studio`} className="text-sm font-semibold text-link">{f.name}</Link><div className="mt-2"><PageHeader title="New video" description="Say what it’s about. You can change every scene before the video is made." /></div>
    {list.length ? <NewVideo slug={slug} brands={list} requestKey={randomUUID()} ai={{ ready: ai.ai_ready, blocked }} /> : <Panel><Empty title="Add a brand first">Videos use a brand’s name, colours and logo.<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel>}</>;
}
