"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import { toPaise } from "@/lib/leads";
import { SPEND_SOURCES } from "@/lib/report";
import { UUID } from "@/lib/studio";
/* The database checks permission, brand access, dates and amount for each call here. */
export async function saveSpend(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const brand = id(d, "brand"), entry = id(d, "entry"), source = str(d, "source"), from = str(d, "from"), to = str(d, "to"), amount = toPaise(str(d, "amount"));
  if (!brand) return { error: "Choose a brand." }; if (!SPEND_SOURCES.some((s) => s === source)) return { error: "Choose where the money was spent." }; if (!isDay(from) || !isDay(to)) return { error: "Choose the first and last day." };
  if (!amount) return { error: "Enter the amount in rupees, such as 25,000." };
  const { error } = await w.db.rpc("save_ad_spend", { p_tenant: w.tenant.id, p_spend: entry as string, p_brand: brand, p_source: source, p_campaign: str(d, "campaign"), p_from: from, p_to: to, p_amount_minor: Number(amount) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); if (entry) redirect(`/app/${w.tenant.slug}/modules/analytics/spend`); return { ok: "Spend added." };
}
export async function deleteSpend(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_ad_spend", { p_spend: id(d, "entry") as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Deleted." };
}
export async function saveReportMail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const mail = id(d, "mail"); const { error } = await w.db.rpc("save_report_mail", { p_tenant: w.tenant.id, p_mail: mail as string, p_brand: id(d, "brand") as string, p_every: str(d, "every"), p_weekday: Number(str(d, "weekday")) || 1, p_hour: Number(str(d, "hour")) || 9, p_readers: d.getAll("readers").map(String).filter((x) => UUID.test(x)) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: mail ? "Saved." : "Added." };
}
export async function deleteReportMail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_report_mail", { p_mail: id(d, "mail") as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
