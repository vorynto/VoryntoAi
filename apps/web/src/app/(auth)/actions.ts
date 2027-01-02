"use server";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { getLegalVersion } from "@/lib/site";
import { env } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { readEmailLink, safeNext } from "@/lib/format";
import { isHuman, NOT_HUMAN } from "@/lib/human";
import { clientInfo, withinRate } from "@/lib/request";
import { stepPending } from "@/lib/second-step";
import { serviceClient, userClient } from "@/lib/supabase/server";

const email = z.email("Enter a valid email address.").max(254).transform((v) => v.toLowerCase());
const password = z.string().min(10, "Use at least 10 characters.").max(72, "Use 72 characters or fewer.").regex(/[A-Za-z]/, "Include at least one letter.").regex(/\d/, "Include at least one number.");
const slow = { error: "Too many attempts. Wait a few minutes and try again." };
/** Straight to the code page when this person uses a second step, so the address and the page always match. */
const enter = async (db: Awaited<ReturnType<typeof userClient>>, user: User | null, next: string): Promise<never> => redirect(user && (await stepPending(db, user)) ? `/second-step?next=${encodeURIComponent(next)}` : next);
const link = (path: string, next: string) => `${env().NEXT_PUBLIC_SITE_URL}${path}?next=${encodeURIComponent(next)}`;

export async function signUp(_: ActionState, data: FormData): Promise<ActionState> {
  const r = z.object({ full_name: z.string().trim().min(2, "Enter your full name.").max(120), email, phone: z.string().trim().regex(/^(\+?[0-9 ()-]{6,20})?$/, "Enter a valid phone number."), password, terms: z.literal("on", "Accept the terms to continue.") }).safeParse(Object.fromEntries(data));
  if (!r.success) return { error: r.error.issues[0]!.message };
  if (!(await withinRate("signup", 10, 3600))) return slow; if (!(await isHuman(data))) return NOT_HUMAN;
  const next = safeNext(data.get("next"));
  const db = await userClient();
  const { data: res, error } = await db.auth.signUp({ email: r.data.email, password: r.data.password, options: { data: { full_name: r.data.full_name, phone: r.data.phone }, emailRedirectTo: link("/auth/confirm", next) } });
  if (error) {
    if (error.status === 429) return slow;
    if (error.code === "weak_password") return { error: "Choose a stronger password." };
    console.error("Sign-up failed", error.code);
    return { error: "We couldn’t create the account. Try again in a moment." };
  }
  // For an address that already exists, Supabase returns no identities. The screen looks the same, so accounts can't be probed.
  if (res.user?.identities?.length) {
    const { ip, userAgent } = await clientInfo();
    const admin = serviceClient();
    for (const doc of ["terms", "privacy"]) await admin.rpc("record_consent", { p_document: doc, p_version: await getLegalVersion(doc), p_ip: ip ?? undefined, p_user_agent: userAgent, p_user: res.user.id });
  }
  redirect(`/verify-email?email=${encodeURIComponent(r.data.email)}&next=${encodeURIComponent(next)}`);
}
export async function resendConfirmation(_: ActionState, data: FormData): Promise<ActionState> {
  const r = email.safeParse(data.get("email"));
  if (!r.success) return { error: "Enter a valid email address." };
  if (!(await withinRate("resend", 3, 600, r.data))) return slow;
  await (await userClient()).auth.resend({ type: "signup", email: r.data, options: { emailRedirectTo: link("/auth/confirm", safeNext(data.get("next"))) } });
  return { ok: "If that address is waiting for confirmation, a new link is on its way." };
}
export async function signIn(_: ActionState, data: FormData): Promise<ActionState> {
  const r = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse(Object.fromEntries(data));
  if (!r.success) return { error: r.error.issues[0]!.message };
  if (!(await withinRate("login", 10, 600, r.data.email)) || !(await withinRate("login-ip", 60, 600))) return slow;
  const db = await userClient(), { data: got, error } = await db.auth.signInWithPassword(r.data);
  if (error?.code === "email_not_confirmed") return { error: "Confirm your email first. Check your inbox for the link." };
  if (error) return { error: "That email and password don’t match." };
  return enter(db, got.user, safeNext(data.get("next")));
}
export async function sendMagicLink(_: ActionState, data: FormData): Promise<ActionState> {
  const r = email.safeParse(data.get("email"));
  if (!r.success) return { error: "Enter your email address first." };
  if (!(await withinRate("magic", 3, 600, r.data))) return slow;
  await (await userClient()).auth.signInWithOtp({ email: r.data, options: { shouldCreateUser: false, emailRedirectTo: link("/auth/confirm", safeNext(data.get("next"))) } });
  return { ok: "If an account exists for that address, a sign-in link is on its way." };
}
export async function signInWithGoogle(data: FormData) {
  const { data: r, error } = await (await userClient()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: link("/auth/callback", safeNext(data.get("next"))) } });
  redirect(error || !r.url ? "/login?error=google" : r.url);
}
export async function requestReset(_: ActionState, data: FormData): Promise<ActionState> {
  const r = email.safeParse(data.get("email"));
  if (!r.success) return { error: "Enter a valid email address." };
  if (!(await withinRate("reset", 3, 600, r.data))) return slow;
  await (await userClient()).auth.resetPasswordForEmail(r.data, { redirectTo: link("/auth/confirm", "/reset-password") });
  return { ok: "If an account exists for that address, a reset link is on its way." };
}
export async function updatePassword(_: ActionState, data: FormData): Promise<ActionState> {
  const r = password.safeParse(data.get("password"));
  if (!r.success) return { error: r.error.issues[0]!.message };
  const db = await userClient();
  const { error } = await db.auth.updateUser({ password: r.data });
  if (error) return { error: error.code === "same_password" ? "Choose a password you haven’t used before." : "This reset link has expired. Ask for a new one." };
  await db.auth.signOut({ scope: "others" });
  redirect("/app");
}
/** Runs on a button press, not on page load, because mail scanners open links and would use up the one-time token. */
export async function confirmLink(_: ActionState, data: FormData): Promise<ActionState> {
  const r = z.object({ token_hash: z.string().min(10), type: z.enum(["signup", "magiclink", "recovery"]) }).safeParse(Object.fromEntries(data));
  if (!r.success) return { error: "This link is incomplete. Open it again from the email." };
  const db = await userClient(), { data: got, error } = await db.auth.verifyOtp(r.data);
  if (error) return { error: "This link has expired or was already used. Ask for a new one." };
  return enter(db, got.user, safeNext(data.get("next")));
}
/** For a link that won't open because the reader's network blocks its address. The same one-time token, checked the same way. */
export async function usePastedLink(state: ActionState, data: FormData): Promise<ActionState> {
  const found = readEmailLink(String(data.get("link") ?? "")); if (!found) return { error: "That isn’t the link from our email. Copy the whole address and paste it again." };
  if (!(await withinRate("paste-link", 20, 600))) return slow;
  const form = new FormData(); for (const [k, v] of Object.entries(found)) form.set(k, v); return confirmLink(state, form);
}
export async function acceptInvite(_: ActionState, data: FormData): Promise<ActionState> {
  const { data: slug, error } = await (await userClient()).rpc("accept_invitation", { p_token: String(data.get("token")) });
  if (error) return { error: errorMessage(error) };
  redirect(`/app/${slug}`);
}
export async function signOut() { await (await userClient()).auth.signOut({ scope: "local" }); redirect("/login"); }
