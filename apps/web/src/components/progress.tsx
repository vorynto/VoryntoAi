"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ActionForm, Submit, type FormAction } from "./form";
import { Notice } from "./ui";
/** Waits for a background job, then refreshes the page. `url` answers with the item's status. */
export function Progress({ url, title, workerOnline, cancel, takes = "This usually takes under a minute.", offline = "The design and writing service isn’t running at the moment. Your brief is saved and will start when it’s back. If it can’t start within 12 hours, it’s cancelled and not counted." }: { url: string; title: string; workerOnline: boolean; takes?: string; offline?: string; cancel?: { action: FormAction; fields: Record<string, string> } }) {
  const router = useRouter(); const [slow, setSlow] = useState(false);
  useEffect(() => {
    let live = true, n = 0; let t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const r = await fetch(url, { cache: "no-store" }).then((x) => (x.ok ? (x.json() as Promise<{ status?: string }>) : null)).catch(() => null);
      if (!live) return;
      if (r && r.status !== "generating") return router.refresh();
      if (++n > 40) setSlow(true);
      t = setTimeout(poll, n < 40 ? 1500 : 5000);
    };
    void poll(); return () => { live = false; clearTimeout(t); };
  }, [url, router]);
  return (
    <div className="mx-auto max-w-md rounded-2xl border bg-surface p-8 text-center">
      <div role="status" aria-live="polite">{workerOnline && <div className="mx-auto mb-5 size-9 animate-spin rounded-full border-3 border-sunken border-t-brand" />}<h2 className="text-xl">{workerOnline ? title : "Waiting in the queue"}</h2>
        <p className="mt-2 text-muted">{slow ? "This is taking longer than usual. You can leave this page and come back." : workerOnline ? takes : "You can leave this page. It will be here when it’s done."}</p></div>
      {!workerOnline && <div className="mt-4 text-left"><Notice tone="warn">{offline}</Notice></div>}
      {cancel && <ActionForm action={cancel.action} className="mt-6">{Object.entries(cancel.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<Submit variant="secondary" size="sm">Cancel</Submit></ActionForm>}
    </div>
  );
}
