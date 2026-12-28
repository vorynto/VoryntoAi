import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ButtonLink, Empty, Panel } from "@/components/ui";
import type { Workspace } from "@/lib/session";
import { aiStatus } from "../poster_design/brief";
import { getChannels, getPictures } from "./data";
import { PostForm, type Initial } from "./post-form";
/** Loads what the form needs, for a new post or a rewrite. */
export async function PostFormFor({ w, initial }: { w: Workspace; initial: Initial }) {
  const slug = w.tenant.slug; const credits = w.feature("ai_credits");
  const [{ data: brands }, channels, pictures, ai] = await Promise.all([w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"), getChannels(w), getPictures(w, initial.post ? initial.brand : undefined), aiStatus(w)]);
  const list = (brands ?? []).filter((b) => !initial.post || b.id === initial.brand).map((b) => ({ ...b, ...(pictures.get(b.id) ?? { posters: [], photos: [] }) }));
  if (!list.length) return <Panel><Empty title={initial.post ? "This brand is archived" : "Add a brand first"}>{initial.post ? "Restore it to rewrite this post." : "Posts are written for a brand, in its tone of voice."}<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel>;
  const blocked = credits?.can_consume ? undefined : credits?.state === "limit_reached" ? "You’ve used all the AI credits in your plan this month. You can still start from your own words." : "Your plan doesn’t include AI writing. You can still start from your own words.";
  return (
    <>
      <PostForm slug={slug} brands={list} channels={channels} initial={initial} requestKey={randomUUID()} ai={{ ready: ai.ai_ready, blocked }} />
      {!ai.ai_ready && ai.external_offered && !ai.allow_external && <p className="mt-4 text-sm text-muted">Your company hasn’t allowed outside AI providers. {w.can("settings.manage") ? <Link href={`/app/${slug}/settings#ai`} className="text-link underline">Review the setting</Link> : "An administrator can change this in Settings."}</p>}
    </>
  );
}
