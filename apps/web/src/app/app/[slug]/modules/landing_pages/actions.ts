"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import type { Json } from "@/lib/database.types";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
import { starter, toAddress } from "@/lib/landing";
import { hasProof, host, toHost, unhost } from "@/lib/page-address";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";

/* The database checks permission, brand access, every field and the plan's limit for each call here. */
const home = (slug: string) => `/app/${slug}/modules/landing_pages`;
export async function createPage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const brand = id(d, "brand"); if (!brand) return { error: "Choose a brand." }; const name = str(d, "name");
  const { data: form } = await w.db.from("lead_forms").select("id").eq("tenant_id", w.tenant.id).eq("brand_id", brand).eq("is_open", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await w.db.rpc("create_landing_page", { p_tenant: w.tenant.id, p_brand: brand, p_name: name, p_slug: toAddress(str(d, "address") || name), p_content: starter(str(d, "template"), form?.id ?? null) as unknown as Json });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${data}`);
}
export async function copyPage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data: p } = await w.db.from("landing_pages").select("brand_id, name, slug, draft").eq("id", str(d, "page")).eq("tenant_id", w.tenant.id).maybeSingle(); if (!p) return { error: "That page no longer exists." };
  const { data, error } = await w.db.rpc("create_landing_page", { p_tenant: w.tenant.id, p_brand: p.brand_id, p_name: `${p.name.slice(0, 112)} (copy)`, p_slug: `${p.slug.slice(0, 50).replace(/-+$/, "")}-${Math.random().toString(36).slice(2, 7)}`, p_content: p.draft });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${data}`);
}
export type PageInput = { name: string; address: string; content: unknown };
export async function savePage(slug: string, page: string, version: number, input: PageInput): Promise<{ error: string } | { version: number }> {
  if (!UUID.test(page)) return { error: "That page no longer exists." }; const w = await getWorkspace(slug);
  const { data, error } = await w.db.rpc("save_landing_page", { p_page: page, p_version: version, p_name: String(input.name), p_slug: String(input.address), p_content: input.content as Json });
  return error ? { error: errorMessage(error) } : { version: data };
}
export async function publishPage(slug: string, page: string, version: number, testimonialsReal: boolean): Promise<{ error: string } | { ok: true }> {
  if (!UUID.test(page)) return { error: "That page no longer exists." }; const w = await getWorkspace(slug);
  const { error } = await w.db.rpc("publish_landing_page", { p_page: page, p_version: version, p_testimonials_real: testimonialsReal === true });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: true };
}
export async function unpublishPage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("unpublish_landing_page", { p_page: str(d, "page") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "The page is offline. Pictures may stay in some browsers for up to an hour." };
}
export async function restorePage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const page = str(d, "page"), from = str(d, "from"); const { error } = await w.db.rpc("restore_landing_page", { p_page: page, p_from: from });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${page}?restored=${Date.now()}`); // a new address starts the editor afresh
}
export async function deletePage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_landing_page", { p_page: str(d, "page") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(home(w.tenant.slug));
}
export async function startTest(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("start_page_test", { p_page: str(d, "page"), p_version: Number(str(d, "version")) || 0, p_testimonials_real: d.get("real") === "on" });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function endTest(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("end_page_test", { p_test: str(d, "test"), p_keep: str(d, "keep") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
/* ---------- the company's own web address */
export async function addAddress(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const brand = id(d, "brand"); if (!brand) return { error: "Choose a brand." };
  // A brand with one live page almost certainly wants it first. They can change it below.
  const { data: live } = await w.db.from("landing_pages").select("id").eq("tenant_id", w.tenant.id).eq("brand_id", brand).not("published_version_id", "is", null).limit(2);
  const { error } = await w.db.rpc("add_page_domain", { p_tenant: w.tenant.id, p_brand: brand, p_host: toHost(str(d, "host")), p_home: (live?.length === 1 ? live[0]!.id : null) as string });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Added. Now add the two records shown for it." };
}
/** The person’s right to ask is checked first. Then our server reads DNS, and only it may say what it found. */
export async function checkAddress(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("check_page_domain", { p_domain: id(d, "domain")! }); if (error) return { error: errorMessage(error) }; const a = data as { id: string; host: string; token: string };
  const found = await hasProof(a.host, a.token); if (found === null) return { error: "We couldn’t look up your records just now. Try again in a minute." };
  if (!found) return { error: "We can’t see the TXT record yet. Check its name and value, then give it some time. It can take up to a day." };
  const db = serviceClient(), r = await db.rpc("page_domain_checked", { p_domain: a.id, p_found: true }); if (r.error) return { error: errorMessage(r.error) };
  if (r.data === "proven") { const done = await host(a.host), h = await db.rpc("page_domain_hosted", { p_domain: a.id, p_done: done }); if (h.error) console.error("Page address not moved on", h.error.code); after(() => dispatchEmails()); }
  refresh(w.tenant.slug); return undefined;
}
export async function setFirstPage(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("set_page_domain_home", { p_domain: id(d, "domain")!, p_home: id(d, "home") as string });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function removeAddress(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("remove_page_domain", { p_domain: id(d, "domain")! }); if (error) return { error: errorMessage(error) };
  const r = data as { id: string; host: string; hosted: boolean }; if (r.hosted && (await unhost(r.host))) await serviceClient().rpc("page_domain_hosted", { p_domain: r.id, p_done: true });
  refresh(w.tenant.slug); return undefined;
}
