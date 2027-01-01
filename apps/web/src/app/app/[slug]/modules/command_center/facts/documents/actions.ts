"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";
/* The database checks permission, brand access and plan for every call here. */
export async function read(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), asset = str(d, "asset"); const { error } = await w.db.rpc("read_document", { p_asset: asset }); if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/command_center/facts/documents/${asset}`);
}
export async function keep(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const parts = d.getAll("part").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 200);
  const { data, error } = await w.db.rpc("keep_document_parts", { p_asset: str(d, "asset"), p_parts: parts }); if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); return { ok: `${data} ${data === 1 ? "fact" : "facts"} added.` };
}
export async function forget(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("forget_document", { p_asset: str(d, "asset") }); if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); return { ok: data ? `${data} ${data === 1 ? "fact" : "facts"} removed.` : "Its facts were already gone." };
}
