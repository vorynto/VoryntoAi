"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TileIcon } from "@/components/icon";
import { ButtonLink } from "@/components/ui";
export function StatusPoller({ orderId }: { orderId: string }) {
  const router = useRouter(); const [s, setS] = useState<{ status: string; next?: string }>({ status: "loading" }); const [slow, setSlow] = useState(false);
  useEffect(() => {
    let live = true, n = 0; let t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const r = await fetch(`/api/orders/${orderId}/status`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : { status: x.status === 404 ? "missing" : "loading" })).catch(() => ({ status: "loading" }));
      if (!live) return;
      setS(r); if (r.next) return router.replace(r.next); if (r.status === "missing") return;
      if (++n > 10) setSlow(true);
      t = setTimeout(poll, n < 10 ? 1500 : 5000);
    };
    void poll(); return () => { live = false; clearTimeout(t); };
  }, [orderId, router]);
  const [title, body] = s.status === "missing" ? ["We can’t find that order", "Check that you’re signed in with the account that placed it."]
    : s.status === "paid" ? ["Payment received", slow ? "Your payment is safe. Setting things up is taking longer than usual, and we’re retrying automatically. We’ll email you when it’s ready." : "Setting up your workspace."]
    : slow ? ["Still waiting for the bank", "If money left your account, you don’t need to pay again. We’ll finish the order and email you as soon as it’s confirmed."] : ["Confirming your payment", "This usually takes a few seconds. Keep this page open."];
  return <div className="card mx-auto max-w-[480px] p-8!" role="status" aria-live="polite">{!slow && s.status !== "missing" && <div className="mb-5 size-9 animate-spin rounded-full border-3 border-sunken border-t-brand" />}{s.status === "paid" && <TileIcon name="check" />}<h1 className="mt-3 text-[27px] md:text-[36px]">{title}</h1><p className="mt-2 text-muted">{body}</p>{(slow || s.status === "missing") && <ButtonLink href="/app" variant="secondary" className="mt-6">Go to your workspaces</ButtonLink>}</div>;
}
