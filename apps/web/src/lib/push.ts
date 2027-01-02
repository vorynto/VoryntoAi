import "server-only";
import { env } from "@/lib/env";
import { firebase, readAccount, type Alert } from "@/lib/firebase";
import { describeNotice } from "@/lib/notices";
import { serviceClient } from "@/lib/supabase/server";
type Due = { id: number; address: string; event: string; data: unknown; notice: number | null; company: string; slug: string };
let send: ((m: Alert) => ReturnType<ReturnType<typeof firebase>>) | null = null;
/** Sends the alerts waiting for people's phones. Does nothing until Firebase is connected. */
export async function dispatchPushes(limit = 100) {
  const { FIREBASE_SERVICE_ACCOUNT, FIREBASE_API_URL } = env(); if (!FIREBASE_SERVICE_ACCOUNT) return { sent: 0, connected: false };
  send ??= firebase(readAccount(FIREBASE_SERVICE_ACCOUNT)!, FIREBASE_API_URL);
  const db = serviceClient(), { data, error } = await db.rpc("claim_pushes", { p_limit: limit }); if (error) throw new Error(error.message);
  const due = data as Due[]; let sent = 0;
  for (let i = 0; i < due.length; i += 10) await Promise.all(due.slice(i, i + 10).map(async (d) => {
    const n = describeNotice(d.event, d.data), r = await send!({ id: d.id, address: d.address, title: d.company, text: n.text, slug: d.slug, path: n.path, notice: d.notice });
    if (r.outcome === "sent") sent++; else if (r.outcome !== "gone") console.error("Alert not sent", r.outcome, r.error);
    await db.rpc("finish_push", { p_id: d.id, p_outcome: r.outcome, p_error: r.error as unknown as string });
  }));
  return { sent, due: due.length };
}
