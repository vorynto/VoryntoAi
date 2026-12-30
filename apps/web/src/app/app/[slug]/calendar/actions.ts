"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
export async function saveEntry(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const from = str(d, "from"), to = str(d, "to") || from; if (!isDay(from) || !isDay(to)) return { error: "Choose real dates." };
  const { error } = await w.db.rpc("save_calendar_entry", { p_tenant: w.tenant.id, p_entry: id(d, "entry") as string, p_brand: id(d, "brand") as string, p_kind: str(d, "kind"), p_title: str(d, "title"), p_notes: str(d, "notes"), p_from: from, p_to: to });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/calendar?month=${from.slice(0, 7)}`);
}
export async function deleteEntry(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_calendar_entry", { p_entry: str(d, "entry") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/calendar`);
}
