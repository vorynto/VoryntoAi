"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button, Notice } from "./ui";

export type ActionState = { error?: string; ok?: string } | undefined;
export type FormAction = (prev: ActionState, data: FormData) => Promise<ActionState>;

export function Submit({ children, pendingLabel = "Working…", ...p }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return <Button {...p} type="submit" disabled={pending || p.disabled}>{pending ? pendingLabel : children}</Button>;
}

export function ActionForm({ action, children, className, resetOnOk, confirm }: { action: FormAction; children: ReactNode; className?: string; resetOnOk?: boolean; confirm?: string }) {
  const [state, run] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const values = useRef<FormData>(null);
  useEffect(() => {
    // React resets uncontrolled fields after an action. Put them back if the action failed, so nobody retypes a form.
    const form = ref.current, saved = values.current;
    if (!form || !saved) return;
    if (state?.ok && resetOnOk) return void form.reset();
    for (const el of Array.from(form.elements)) {
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) el.checked = saved.getAll(el.name).includes(el.value);
      else if ((el instanceof HTMLInputElement && el.type !== "password" && el.type !== "hidden") || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        const v = saved.get(el.name); if (typeof v === "string") el.value = v;
      }
    }
  }, [state, resetOnOk]);
  return (
    <form ref={ref} className={className} action={(d) => { values.current = d; run(d); }} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {children}
      {state?.error && <div className="mt-4"><Notice tone="danger">{state.error}</Notice></div>}
      {state?.ok && <div className="mt-4"><Notice>{state.ok}</Notice></div>}
    </form>
  );
}
