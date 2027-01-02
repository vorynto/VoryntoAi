"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { getCatalog } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";
import { safeNext } from "@/lib/format";
import { withinRate } from "@/lib/request";
import { cleanCode } from "@/lib/second-step";
import { getUser, requireUser } from "@/lib/session";
import { serviceClient, userClient } from "@/lib/supabase/server";

const slow = { error: "Too many attempts. Wait a few minutes and try again." }, wrong = { error: "That code isn’t right. Wait for a new one in your app and try again." }, failed = { error: "That didn’t work. Try again in a moment." };
/** Checks a code from the person's app, and marks this session as fully signed in. */
async function check(user: string, factor: string, typed: FormDataEntryValue | null): Promise<{ error: string } | null> {
  const code = cleanCode(String(typed ?? "")); if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your app." };
  if (!(await withinRate("second-step", 10, 600, user))) return slow;
  const { error } = await (await userClient()).auth.mfa.challengeAndVerify({ factorId: factor, code }); return error ? (error.status === 429 ? slow : wrong) : null;
}
export async function passStep(_: ActionState, d: FormData): Promise<ActionState> {
  const user = (await getUser()) ?? redirect("/login"); const f = user.factors?.find((x) => x.status === "verified"); if (!f) redirect(safeNext(d.get("next")));
  const bad = await check(user.id, f.id, d.get("code")); if (bad) return bad; redirect(safeNext(d.get("next")));
}
/** A recovery code turns the second step off, so the person can set it up again on a new phone. */
export async function passWithRecovery(_: ActionState, d: FormData): Promise<ActionState> {
  const user = (await getUser()) ?? redirect("/login"); if (!(await withinRate("recovery-code", 10, 3600, user.id))) return slow;
  const admin = serviceClient(); const { data: ok, error } = await admin.rpc("use_recovery_code", { p_user: user.id, p_code: String(d.get("recovery") ?? "") }); if (error) return failed; if (!ok) return { error: "That recovery code isn’t right, or it was already used." };
  for (const f of user.factors ?? []) { const r = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: user.id }); if (r.error) return failed; }
  redirect("/account/security?recovered=1");
}
export type Setup = { factor: string; qr: string; secret: string };
export async function startStep(): Promise<{ error: string } | Setup> {
  const user = await requireUser(), { auth } = await userClient(); if (user.factors?.some((f) => f.status === "verified")) return { error: "It’s already on. Reload the page." };
  for (const f of user.factors ?? []) await auth.mfa.unenroll({ factorId: f.id }); // left over from an unfinished try
  const { data, error } = await auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app", issuer: (await getCatalog()).settings.branding.product_name }); if (error) return failed;
  return { factor: data.id, secret: data.totp.secret, qr: `data:image/svg+xml;base64,${Buffer.from(data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, "")).toString("base64")}` };
}
export async function finishStep(factor: string, code: string): Promise<{ error: string } | { codes: string[] }> {
  const user = await requireUser(); return (await check(user.id, String(factor), String(code))) ?? makeCodes();
}
async function makeCodes(): Promise<{ error: string } | { codes: string[] }> { const { data, error } = await (await userClient()).rpc("make_recovery_codes"); return error ? { error: errorMessage(error) } : { codes: data }; }
/** New codes need a fresh code from the app, so an unlocked computer isn't enough. */
export async function newCodes(code: string): Promise<{ error: string } | { codes: string[] }> {
  const user = await requireUser(), f = user.factors?.find((x) => x.status === "verified"); return f ? (await check(user.id, f.id, String(code))) ?? makeCodes() : failed;
}
export async function stopStep(code: string): Promise<{ error: string } | { off: true }> {
  const user = await requireUser(), f = user.factors?.find((x) => x.status === "verified"); if (!f) return failed; const bad = await check(user.id, f.id, String(code)); if (bad) return bad;
  const db = await userClient(); for (const x of user.factors ?? []) { const { error } = await db.auth.mfa.unenroll({ factorId: x.id }); if (error) return failed; }
  await db.auth.refreshSession(); await db.rpc("forget_recovery_codes"); return { off: true };
}
