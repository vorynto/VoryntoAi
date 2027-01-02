"use client";
import Link from "next/link";
import { useState } from "react";
import type { Feature, Plan } from "@/lib/catalog";
import { INTERVALS, intervalMonths, money, type Interval } from "@/lib/format";
import { Icon } from "../icon";
import { buttonClass, cx } from "../ui";

const label = (f: Feature, e: { unlimited: boolean; limit: number | null }) =>
  e.unlimited ? `Unlimited ${f.name.toLowerCase()}` : f.unit === "MB" ? `${Math.round((e.limit ?? 0) / 1024)} GB storage` : `${new Intl.NumberFormat("en-IN").format(e.limit ?? 0)} ${(e.limit === 1 && one[f.key]) || f.name.toLowerCase()}${f.limit_type === "monthly" ? " a month" : ""}`;
const one: Record<string, string> = { users: "team member", brands: "brand", social_accounts: "social media account" };
const highlights = ["users", "brands", "poster_generations", "scheduled_posts", "social_accounts", "video_generations", "leads"];

export function PricingPlans({ plans, features, compact }: { plans: Plan[]; features: Feature[]; compact?: boolean }) {
  const intervals = (Object.keys(INTERVALS) as Interval[]).filter((i) => plans.some((p) => p.prices.some((x) => x.interval === i)));
  const [interval, setInterval] = useState<Interval>(intervals.includes("monthly") ? "monthly" : (intervals[0] ?? "monthly"));
  if (!plans.length) return <p className="rounded-xl border border-dashed p-10 text-center text-muted">Plans will be published here soon. <Link href="/contact" className="text-link underline">Contact us</Link> in the meantime.</p>;
  return (
    <div>
      {intervals.length > 1 && (
        <div role="radiogroup" aria-label="Billing period" className="mb-8 inline-flex gap-[3px] rounded-[11px] border bg-surface p-1">
          {intervals.map((i) => (
            <button key={i} type="button" role="radio" aria-checked={interval === i} onClick={() => setInterval(i)} className={cx("rounded-[9px] px-4 py-2.5 font-semibold", interval === i && "bg-tint text-link")}>{INTERVALS[i]}</button>
          ))}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const pr = p.prices.find((x) => x.interval === interval && x.currency === "INR");
          const monthly = p.prices.find((x) => x.interval === "monthly" && x.currency === "INR");
          const saving = pr && monthly && interval !== "monthly" ? Math.round((1 - pr.amount_minor / (monthly.amount_minor * intervalMonths[interval])) * 100) : 0;
          const sales = p.is_contact_sales;
          const mods = features.filter((f) => f.category === "module" && p.entitlements[f.key]).length;
          const lines = highlights.flatMap((k) => { const f = features.find((x) => x.key === k), e = p.entitlements[k]; return f && f.release_status !== "in_development" && e ? [label(f, e)] : []; });
          return (
            <div key={p.code} data-testid={`plan-${p.code}`} className={cx("card lift flex flex-col", p.is_recommended && "border-brand! shadow-[0_0_35px_#2ee2c014]!")}>
              <p className="min-h-7">{p.is_recommended ? <span className="pill">Recommended</span> : <span className="text-[13px] text-muted">{p.trial_days ? `${p.trial_days}-day trial` : "Plan"}</span>}</p>
              <h3 className="mt-3 text-[19px]">{p.name}</h3>
              <div className="mt-2 min-h-[92px]">
                {sales ? <><p className="text-[38px] leading-tight font-extrabold tracking-[-0.05em]">Custom</p><p className="mt-1 text-sm text-muted">Contact sales</p></> : pr ? (
                  <><p className="text-[38px] leading-tight font-extrabold tracking-[-0.05em] tabular-nums">{money(Math.round(pr.amount_minor / intervalMonths[interval] / 100) * 100)}<span className="text-sm font-normal tracking-normal text-muted"> / month</span></p>
                    <p className="mt-1 text-sm text-muted">{interval === "monthly" ? "Billed monthly, plus GST" : `${money(pr.amount_minor)} billed ${interval === "annual" ? "yearly" : "quarterly"}, plus GST`}{saving > 0 && <span className="font-semibold text-link"> · save {saving}%</span>}</p></>
                ) : <p className="text-sm text-muted">Not offered {INTERVALS[interval].toLowerCase()}. Choose another billing period.</p>}
              </div>
              {!compact && p.description && <p className="mt-3 text-sm text-muted">{p.description}</p>}
              <ul className="my-5 flex-1 space-y-2.5 text-sm text-muted">{[`${mods} services`, ...lines].map((l) => <li key={l} className="flex gap-2.5"><Icon name="check" className="mt-0.5 size-4! text-link" />{l}</li>)}</ul>
              {sales ? <Link href="/enterprise-sales" className={buttonClass({ variant: "secondary" })}>Contact sales</Link> : pr && (
                <div className="grid gap-2">
                  <Link href={`/checkout?plan=${p.code}&interval=${interval}${p.trial_days ? "&trial=1" : ""}`} className={buttonClass({ variant: p.is_recommended ? "primary" : "secondary" })}>{p.trial_days ? `Start ${p.trial_days}-day trial` : `Select ${p.name}`}</Link>
                  {p.trial_days > 0 && <Link href={`/checkout?plan=${p.code}&interval=${interval}`} className="py-1 text-center text-sm font-semibold text-link hover:underline">Buy now</Link>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
