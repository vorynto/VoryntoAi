"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Notice } from "@/components/ui";
import { cancelPoster } from "../actions";
export function Progress({ slug, design, workerOnline, canCancel }: { slug: string; design: string; workerOnline: boolean; canCancel: boolean }) {
  const router = useRouter(); const [slow, setSlow] = useState(false);
  useEffect(() => {
    let live = true, n = 0; let t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const r = await fetch(`/api/designs/${design}/status`, { cache: "no-store" }).then((x) => (x.ok ? (x.json() as Promise<{ status?: string }>) : null)).catch(() => null);
      if (!live) return;
      if (r && r.status !== "generating") return router.refresh();
      if (++n > 40) setSlow(true);
      t = setTimeout(poll, n < 40 ? 1500 : 5000);
    };
    void poll(); return () => { live = false; clearTimeout(t); };
  }, [design, router]);
  return (
    <div className="mx-auto max-w-md rounded-2xl border bg-surface p-8 text-center">
      <div role="status" aria-live="polite">{workerOnline && <div className="mx-auto mb-5 size-9 animate-spin rounded-full border-3 border-sunken border-t-brand" />}<h2 className="text-xl">{workerOnline ? "Making your designs" : "Your poster is in the queue"}</h2>
        <p className="mt-2 text-muted">{slow ? "This is taking longer than usual. You can leave this page and come back." : workerOnline ? "This usually takes under a minute." : "You can leave this page. It will be here when it’s done."}</p></div>
      {!workerOnline && <div className="mt-4 text-left"><Notice tone="warn">The poster service isn’t running at the moment. Your brief is saved and will start when it’s back. If it can’t start within 12 hours, it’s cancelled and not counted.</Notice></div>}
      {canCancel && <ActionForm action={cancelPoster} className="mt-6"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="design" value={design} /><Submit variant="secondary" size="sm">Cancel</Submit></ActionForm>}
    </div>
  );
}
