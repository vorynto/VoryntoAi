"use client";
import Link from "next/link";
import { useState } from "react";
import type { Feature, Plan } from "@/lib/catalog";
import { INTERVALS, intervalMonths, money, type Interval } from "@/lib/format";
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
        <div role="radiogroup" aria-label="Billing period" className="mb-8 inline-flex rounded-lg border bg-surface p-1">
          {intervals.map((i) => (
            <button key={i} type="button" role="radio" aria-checked={interval === i} onClick={() => setInterval(i)} className={cx("rounded-md px-4 py-2 text-sm font-semibold", interval === i ? "bg-action text-on-action" : "text-muted")}>{INTERVALS[i]}</button>
          ))}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const pr = p.prices.find((x) => x.interval === interval && x.currency === "INR");
          const monthly = p.prices.find((x) => x.interval === "monthly" && x.currency === "INR");
          const saving = pr && monthly && interval !== "monthly" ? Math.round((1 - pr.amount_minor / (monthly.amount_minor * intervalMonths[interval])) * 100) : 0;
          const sales = p.is_contact_sales;
          const mods = features.filter((f) => f.category === "module" && p.entitlements[f.key]).length;
          return (
            <div key={p.code} data-testid={`plan-${p.code}`} className={cx("flex flex-col rounded-xl border bg-surface p-6", p.is_recommended && "border-2 border-brand")}>
              <div className="flex items-center justify-between gap-2"><h3 className="text-xl">{p.name}</h3>{p.is_recommended && <span className="rounded-md bg-tint px-2 py-0.5 text-xs font-semibold text-link">Recommended</span>}</div>
              <p className="mt-2 min-h-12 text-sm text-muted">{p.description}</p>
              <div className="mt-5 min-h-20">
                {sales ? <p className="text-2xl font-bold">Custom</p> : pr ? (
                  <><p className="text-3xl font-bold tracking-tight tabular-nums">{money(Math.round(pr.amount_minor / intervalMonths[interval] / 100) * 100)}<span className="text-sm font-normal tracking-normal text-muted"> / month</span></p>
                    <p className="mt-1 text-sm text-muted">{interval === "monthly" ? "Billed monthly, plus GST" : `${money(pr.amount_minor)} billed ${interval === "annual" ? "yearly" : "quarterly"}, plus GST`}{saving > 0 && <span className="font-semibold text-link"> · save {saving}%</span>}</p></>
                ) : <p className="text-sm text-muted">Not offered {INTERVALS[interval].toLowerCase()}. Choose another billing period.</p>}
              </div>
              {sales ? <Link href="/contact?topic=enterprise" className={buttonClass({ variant: "secondary" })}>Talk to sales</Link> : pr && (
                <div className="grid gap-2">
                  <Link href={`/checkout?plan=${p.code}&interval=${interval}${p.trial_days ? "&trial=1" : ""}`} className={buttonClass({ variant: p.is_recommended ? "primary" : "secondary" })}>{p.trial_days ? `Start ${p.trial_days}-day trial` : `Choose ${p.name}`}</Link>
                  {p.trial_days > 0 && <Link href={`/checkout?plan=${p.code}&interval=${interval}`} className="py-1 text-center text-sm font-semibold text-link hover:underline">Buy now</Link>}
                </div>
              )}
              {!compact && (
                <ul className="mt-6 space-y-2 border-t pt-5 text-sm">
                  <li className="font-semibold">{mods} modules</li>
                  {highlights.map((k) => { const f = features.find((x) => x.key === k), e = p.entitlements[k]; return f && f.release_status !== "in_development" && e ? <li key={k}>{label(f, e)}</li> : null; })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
