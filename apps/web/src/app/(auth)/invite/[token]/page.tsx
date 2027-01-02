import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Notice } from "@/components/ui";
import { getUser, requireUser } from "@/lib/session";
import { anonClient } from "@/lib/supabase/server";
import { acceptInvite, signOut } from "../../actions";
export const metadata = { title: "Invitation" };
export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data } = await anonClient().rpc("preview_invitation", { p_token: token });
  const inv = data as { company: string; email: string; status: string } | null;
  const user = await getUser(); if (user) await requireUser(`/invite/${token}`);
  if (!inv || !["pending", "accepted"].includes(inv.status)) return <><h1 className="text-[27px]">This invitation isn’t valid</h1><p className="mt-2 text-muted">It may have expired or been withdrawn. Ask the person who invited you to send a new one.</p></>;
  const next = encodeURIComponent(`/invite/${token}`);
  return (
    <>
      <p className="eyebrow">Invitation</p><h1 className="text-[27px] md:text-[36px]">Join {inv.company}</h1>
      <p className="mt-2 text-muted">This invitation is for <strong className="text-ink">{inv.email}</strong>.</p>
      <div className="mt-6">
        {!user ? <div className="grid gap-3"><ButtonLink href={`/signup?next=${next}&email=${encodeURIComponent(inv.email)}`}>Create an account</ButtonLink><ButtonLink href={`/login?next=${next}`} variant="secondary">I already have an account</ButtonLink></div>
          : user.email?.toLowerCase() !== inv.email ? <><Notice tone="warn">You’re signed in as {user.email}. Log out and use {inv.email} to accept.</Notice><form action={signOut} className="mt-4"><Submit variant="secondary">Log out</Submit></form></>
          : <ActionForm action={acceptInvite}><input type="hidden" name="token" value={token} /><Submit className="w-full">Join workspace</Submit></ActionForm>}
      </div>
    </>
  );
}
