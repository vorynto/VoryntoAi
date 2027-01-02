"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";
import { ISSUES, issueWords, siteAddress, siteName } from "@/lib/site-check";
/* The database checks who may manage each website, and the worker checks what it may connect to. */
const home = (slug: string) => `/app/${slug}/modules/seo`;
export async function addSite(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const url = siteAddress(str(d, "url")); if (!url) return { error: errorMessage({ message: "INVALID_SITE" }) };
  const { data, error } = await w.db.rpc("add_site", { p_tenant: w.tenant.id, p_brand: str(d, "brand"), p_url: url, p_confirmed: d.get("confirmed") === "on" }); if (error) return { error: errorMessage(error) };
  // Adding it is asking for the first check. If that can't start now, the page has a button for it.
  await w.db.rpc("request_site_check", { p_site: data }); refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${data}`);
}
export async function checkSite(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("request_site_check", { p_site: str(d, "site") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function cancelCheck(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("cancel_site_check", { p_check: str(d, "check") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function saveTopics(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("save_site_topics", { p_site: str(d, "site"), p_topics: str(d, "topics").split("\n") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved. The next check looks for these." };
}
export async function repeatCheck(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const every = str(d, "every"); const { error } = await w.db.rpc("repeat_site_check", { p_site: str(d, "site"), p_repeats: (every || null) as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: every ? "Saved. We’ll tell you when something urgent appears." : "Saved. It runs only when someone asks." };
}
export async function deleteSite(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_site", { p_site: str(d, "site") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(home(w.tenant.slug));
}
export async function hideIssue(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("hide_site_issue", { p_site: str(d, "site"), p_code: str(d, "code"), p_hidden: d.get("hidden") === "true" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function makeTask(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const code = str(d, "code"), site = id(d, "site"); if (!site || !ISSUES[code]) return { error: errorMessage({ message: "NOT_FOUND", code: "42501" }) };
  const { data: s } = await w.db.from("sites").select("url").eq("id", site).maybeSingle(); if (!s) return { error: errorMessage({ code: "42501" }) }; const words = issueWords(code);
  const { data, error } = await w.db.rpc("make_site_task", { p_site: site, p_code: code, p_title: `${words.title} on ${siteName(s.url)}`.slice(0, 160), p_details: `${words.why}\n\nWhat to do: ${words.how}\n\nThe pages are listed in the website check.` });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/tasks/${data}`);
}
