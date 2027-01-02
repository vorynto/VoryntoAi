import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Where } from "./where";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const variants = {
  primary: "border border-action bg-action text-on-action hover:opacity-90",
  secondary: "border border-line bg-surface text-ink hover:border-brand",
  ghost: "text-link hover:bg-tint",
  danger: "border border-danger/40 text-danger hover:bg-danger-tint",
};
type Look = { variant?: keyof typeof variants; size?: "sm" | "md" | "lg" };
export const buttonClass = ({ variant = "primary", size = "md" }: Look = {}) =>
  cx("inline-flex items-center justify-center gap-2 rounded-[9px] font-semibold whitespace-nowrap transition hover:-translate-y-px disabled:translate-y-0 disabled:opacity-50",
    size === "sm" ? "px-[11px] py-[7px] text-[13px]" : size === "lg" ? "px-[17px] py-[11px] text-base" : "px-4 py-2.5 text-sm", variants[variant]);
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
const tones = { good: "bg-tint text-link", warn: "border-warn/25 bg-warn-tint text-warn", danger: "border-danger/25 bg-danger-tint text-danger", neutral: "bg-sunken text-muted" };
export type Tone = keyof typeof tones;
export const Badge = ({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cx("inline-flex items-center rounded-full border px-2.5 py-1 text-xs whitespace-nowrap", tones[tone])}>{children}</span>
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
  <section className={cx("rounded-[15px] border bg-surface shadow-[0_5px_18px_#00000008]", className)}>
    {title && (
      <div className="flex flex-wrap items-start justify-between gap-3 px-[17px] pt-[17px] sm:px-[23px] sm:pt-[23px]">
        <div><h2 className="text-[21px] leading-tight tracking-[-0.02em]">{title}</h2>{description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}</div>
        {action}
      </div>
    )}
    <div className="p-[17px] sm:p-[23px]">{children}</div>
  </section>
);
export const PageHeader = ({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div><Where /><h1 className="text-[30px] sm:text-4xl">{title}</h1>{description && <p className="mt-2 max-w-prose text-[15px] text-muted">{description}</p>}</div>
    {action}
  </div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-lg border border-dashed px-6 py-10 text-center"><p className="font-semibold">{title}</p>{children && <div className="mx-auto mt-1.5 max-w-prose text-sm text-muted">{children}</div>}</div>
);
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="relative -mx-[17px] overflow-x-auto sm:-mx-[23px] print:overflow-visible" tabIndex={0} role="group" aria-label="Scrollable table">
      <table className="w-full text-left text-sm tabular-nums [&_td]:border-t [&_td]:px-[17px] [&_td]:py-[13px] sm:[&_td]:px-[23px] [&_td]:align-middle print:text-xs print:[&_td]:px-2 print:[&_th]:px-2 print:[&_tr>:first-child]:pl-5">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className="px-[17px] pb-2.5 text-xs font-semibold tracking-[0.06em] whitespace-nowrap text-muted uppercase sm:px-[23px]">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
/** A plain meter is for targets, where full is good. Otherwise nearly full is a warning. */
export function Meter({ used, limit, label, tone }: { used: number; limit: number; label: string; tone?: "plain" }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : used > 0 ? 100 : 0;
  return (
    <div role="meter" aria-label={label} aria-valuenow={used} aria-valuemin={0} aria-valuemax={Math.max(limit, used)} className="h-2 overflow-hidden rounded-full bg-line">
      <div className={cx("h-full rounded-full", !tone && pct >= 100 ? "bg-danger" : !tone && pct >= 80 ? "bg-warn" : "bg-linear-to-r from-[var(--brand-2)] to-brand")} style={{ width: `${pct}%` }} />
    </div>
  );
}
/** The last word of the name takes the accent colour, as in the design. */
export const Logo = ({ name, className }: { name: string; className?: string }) => {
  const at = name.lastIndexOf(" "), [first, last] = at > 0 ? [name.slice(0, at), name.slice(at)] : [name, ""];
  return <span className={cx("inline-flex items-center gap-2.5 text-[19px] font-extrabold tracking-[-0.03em] whitespace-nowrap sm:text-[23px]", className)}><span className="mark" aria-hidden="true">{name.charAt(0).toUpperCase()}</span><span className="lowercase">{first}<span className="text-link">{last}</span></span></span>;
};
/** One number with its name. The note says where it comes from or what it means. */
export const Metric = ({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) => (
  <div className="card"><dt className="text-[13px] text-muted">{label}</dt><dd className="my-1.5 text-[23px] leading-tight font-bold tracking-[-0.045em] break-words tabular-nums sm:text-[30px]">{value}</dd>{note && <dd className="text-[13px] text-link">{note}</dd>}</div>
);
