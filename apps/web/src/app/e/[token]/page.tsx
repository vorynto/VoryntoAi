import { notFound } from "next/navigation";
import { Button } from "@/components/ui";
import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
export const metadata = { title: { absolute: "Email preferences" }, robots: { index: false }, referrer: "no-referrer" };
/** Opened from a link in a marketing email. Nothing changes until the button is pressed, because mail scanners open links too. */
export default async function Preferences({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params; if (!UUID.test(token)) notFound(); const { data, error } = await serviceClient().rpc("email_recipient", { p_token: token }); if (error) throw new Error(error.message); if (!data) notFound();
  const p = data as { brand: string; email: string; test: boolean; stopped: boolean };
  return (
    <main className="grid min-h-dvh place-items-center p-6"><div className="w-full max-w-md rounded-2xl border bg-surface p-8 text-center"><p className="font-semibold">{p.brand}</p><h1 className="mt-3 text-2xl">{p.test ? "This was a test" : p.stopped ? "You won’t get more emails" : "Stop these emails?"}</h1>
      <p className="mt-3 text-muted">{p.test ? "This link works in real emails. There’s nothing to stop here." : p.stopped ? `${p.brand} can’t send marketing emails to ${p.email} any more.` : `${p.email} gets marketing emails from ${p.brand}.`}</p>
      {!p.test && <form method="post" action={`/e/${token}/stop`} className="mt-6"><input type="hidden" name="choice" value={p.stopped ? "start" : "stop"} /><Button type="submit" variant={p.stopped ? "secondary" : "primary"}>{p.stopped ? "That was a mistake, start again" : "Unsubscribe"}</Button></form>}</div></main>
  );
}
