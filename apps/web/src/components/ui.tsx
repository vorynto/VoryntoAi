import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const variants = {
  primary: "bg-action text-on-action hover:opacity-90",
  secondary: "border border-line bg-surface text-ink hover:border-muted",
  ghost: "text-link hover:bg-tint",
  danger: "border border-danger/40 text-danger hover:bg-danger-tint",
};
type Look = { variant?: keyof typeof variants; size?: "sm" | "md" | "lg" };
export const buttonClass = ({ variant = "primary", size = "md" }: Look = {}) =>
  cx("inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition disabled:opacity-50",
    size === "sm" ? "px-3 py-1.5 text-sm" : size === "lg" ? "px-6 py-3 text-base" : "px-4 py-2.5 text-sm", variants[variant]);
export const Button = ({ variant, size, className, ...p }: ComponentProps<"button"> & Look) => <button type="button" {...p} className={cx(buttonClass({ variant, size }), className)} />;
export const ButtonLink = ({ variant, size, className, ...p }: ComponentProps<typeof Link> & Look) => <Link {...p} className={cx(buttonClass({ variant, size }), className)} />;

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium">{label}</label>
      {children}
      {hint && <p id={`${htmlFor}-hint`} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}
export function TextField({ label, name, hint, ...p }: { label: string; name: string; hint?: ReactNode } & ComponentProps<"input">) {
  const id = p.id ?? name;
  return <Field label={label} hint={hint} htmlFor={id}><input {...p} id={id} name={name} aria-describedby={hint ? `${id}-hint` : undefined} className="field" /></Field>;
}
export function SelectField({ label, name, hint, options, placeholder, ...p }: { label: string; name: string; hint?: ReactNode; placeholder?: string; options: readonly (string | { value: string; label: string })[] } & ComponentProps<"select">) {
  const id = p.id ?? name;
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <select {...p} id={id} name={name} className="field">
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => { const v = typeof o === "string" ? { value: o, label: o } : o; return <option key={v.value} value={v.value}>{v.label}</option>; })}
      </select>
    </Field>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "danger"; title?: string; children?: ReactNode }) {
  const t = { info: "bg-tint text-ink", warn: "bg-warn-tint text-warn", danger: "bg-danger-tint text-danger" }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("rounded-lg px-4 py-3 text-sm", t)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}
const tones = { good: "bg-tint text-link", warn: "bg-warn-tint text-warn", danger: "bg-danger-tint text-danger", neutral: "bg-sunken text-muted" };
export type Tone = keyof typeof tones;
export const Badge = ({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cx("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone])}>{children}</span>
);
const statusTone: Record<string, Tone> = {
  active: "good", trialing: "good", succeeded: "good", fulfilled: "good", captured: "good", paid: "good", sent: "good", accepted: "good", processed: "good",
  approved: "good", in_review: "warn", changes_requested: "warn", generating: "neutral", rejected: "danger",
  past_due: "warn", grace_period: "warn", pending: "warn", failed: "danger", suspended: "danger", needs_attention: "danger", amount_mismatch: "danger", duplicate: "danger", expired: "danger",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={statusTone[status]}>{status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}</Badge>;
export const ReleaseBadge = ({ status }: { status: string }) =>
  status === "available" ? <Badge tone="good">Available</Badge> : status === "beta" ? <Badge tone="good">Beta</Badge> : <Badge>In development</Badge>;

export const Panel = ({ title, description, action, children, className }: { title?: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx("rounded-xl border bg-surface", className)}>
    {title && (
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div><h2 className="text-lg">{title}</h2>{description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}</div>
        {action}
      </div>
    )}
    <div className="p-5">{children}</div>
  </section>
);
export const PageHeader = ({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) => (
  <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
    <div><h1 className="text-2xl sm:text-3xl">{title}</h1>{description && <p className="mt-1.5 max-w-prose text-muted">{description}</p>}</div>
    {action}
  </div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-lg border border-dashed px-6 py-10 text-center"><p className="font-semibold">{title}</p>{children && <div className="mx-auto mt-1.5 max-w-prose text-sm text-muted">{children}</div>}</div>
);
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="relative -mx-5 overflow-x-auto print:overflow-visible" tabIndex={0} role="group" aria-label="Scrollable table">
      <table className="w-full text-left text-sm tabular-nums [&_td]:border-t [&_td]:px-5 [&_td]:py-3 [&_td]:align-middle print:text-xs print:[&_td]:px-2 print:[&_th]:px-2 print:[&_tr>:first-child]:pl-5">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className="px-5 pb-2.5 font-medium whitespace-nowrap text-muted">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Meter({ used, limit, label }: { used: number; limit: number; label: string }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : used > 0 ? 100 : 0;
  return (
    <div role="meter" aria-label={label} aria-valuenow={used} aria-valuemin={0} aria-valuemax={Math.max(limit, used)} className="h-1.5 overflow-hidden rounded-full bg-sunken">
      <div className={cx("h-full rounded-full", pct >= 100 ? "bg-danger" : pct >= 80 ? "bg-warn" : "bg-brand")} style={{ width: `${pct}%` }} />
    </div>
  );
}
export const Logo = ({ name, light }: { name: string; light?: boolean }) => (
  <span className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
    <svg viewBox="0 0 28 28" className="size-7" aria-hidden="true">
      <path d="M4 6l10 17L24 6" fill="none" stroke={light ? "#fff" : "currentColor"} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="4" cy="6" r="3" fill="var(--brand)" /><circle cx="24" cy="6" r="3" fill="var(--brand)" /><circle cx="14" cy="23" r="3.5" fill={light ? "#fff" : "currentColor"} />
    </svg>
    {name}
  </span>
);
