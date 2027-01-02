"use server";
import type { ActionState } from "@/components/form";
import { refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";
import { NOTICE_KINDS } from "@/lib/notices";
export async function markRead(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("mark_notifications_read", { p_tenant: w.tenant.id, p_notification: null as unknown as number }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function saveNoticeSettings(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("save_notification_settings", { p_tenant: w.tenant.id, p_settings: Object.keys(NOTICE_KINDS).map((kind) => ({ kind, in_app: str(d, `${kind}-app`) === "on", email: str(d, `${kind}-email`) === "on", push: str(d, `${kind}-push`) === "on" })) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
