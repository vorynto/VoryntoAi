"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { toPaise } from "@/lib/leads";
import { CHANNELS } from "@/lib/strategy";
const count = (v: string) => { const t = v.replace(/[,\s]/g, ""); return !t ? null : /^\d{1,8}$/.test(t) ? Number(t) : undefined; };
export async function saveStrategy(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), strategy = id(d, "strategy"), brand = id(d, "brand"), from = str(d, "from"), to = str(d, "to"), budget = toPaise(str(d, "budget")), leads = count(str(d, "leads")), won = count(str(d, "won"));
  if (!brand) return { error: "Choose a brand." }; if (!isDay(from) || !isDay(to)) return { error: "Choose the first and last day." };
  if (budget === undefined) return { error: "Enter the budget in rupees, such as 50,000, or leave it empty." }; if (leads === undefined || won === undefined) return { error: "Targets must be whole numbers, or empty." };
  const shares = Object.keys(CHANNELS).map((channel) => ({ channel, share: str(d, `share_${channel}`), plan: str(d, `plan_${channel}`) })).filter((c) => c.share || c.plan);
  if (shares.some((c) => c.share && !/^\d{1,3}$/.test(c.share))) return { error: "Each share must be a whole number from 0 to 100." };
  const { data, error } = await w.db.rpc("save_strategy", { p_tenant: w.tenant.id, p_strategy: strategy as string, p_version: (strategy ? Number(str(d, "version")) : null) as number, p_brand: brand, p_name: str(d, "name"), p_goal: str(d, "goal"), p_from: from, p_to: to, p_audience: str(d, "audience"), p_message: str(d, "message"), p_notes: str(d, "notes"),
    p_budget_minor: (budget === null ? null : Number(budget)) as number, p_leads: leads as number, p_won: won as number, p_channels: shares.map((c) => ({ ...c, share: Number(c.share || 0) })) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/strategy/${data}`);
}
export async function setStatus(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), { error } = await w.db.rpc("set_strategy_status", { p_strategy: id(d, "strategy") as string, p_status: str(d, "status") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function deleteStrategy(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), { error } = await w.db.rpc("delete_strategy", { p_strategy: id(d, "strategy") as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/strategy`);
}
