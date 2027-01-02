"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Button, Field, Notice, SelectField, TextField } from "@/components/ui";
import { CATEGORIES, STATES } from "@/lib/content/places";
import { money } from "@/lib/format";
import { getQuote, placeOrder, startTrial, type Quote } from "./actions";

type Purchase = { kind: string; tenant?: string; version?: string; interval?: string; addon?: string; quantity: number };
export function CheckoutForm({ trial, purchase, company, name, planLabel, canChooseQuantity }: { trial: boolean; purchase: Purchase; company: { name: string; state: string; gstin: string } | null; name: string; planLabel: string; canChooseQuantity: boolean }) {
  const [state, setState] = useState(company?.state ?? "");
  const [quantity, setQuantity] = useState(1);
  const [typed, setTyped] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ quote?: Quote; error?: string }>({});
  const [couponError, setCouponError] = useState("");
  const key = JSON.stringify({ ...purchase, quantity, coupon, state });
  useEffect(() => {
    if (trial) return;
    let live = true;
    getQuote(JSON.parse(key)).then((r) => {
      if (!live) return;
      if (r.error && coupon) { setCouponError(r.error); setCoupon(""); } else setResult(r);
    }).catch(() => live && setResult({ error: "We couldn’t load the price. Refresh the page to try again." }));
    return () => { live = false; };
  }, [key, trial, coupon]);
  const q = result.quote;
  const rate = (q?.tax_breakdown.rate_bps ?? 0) / 100;
  return (
    <ActionForm action={trial ? startTrial : placeOrder} className="mt-8 grid items-start gap-8 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-8">
        {Object.entries({ ...purchase, quantity, coupon }).map(([k, v]) => v !== undefined && k !== "quantity" && <input key={k} type="hidden" name={k} value={v} />)}
        {purchase.kind === "new" && (
          <fieldset className="space-y-4 rounded-xl border bg-surface p-6"><legend className="float-left mb-4 w-full text-lg font-semibold">Your company</legend>
            <div className="clear-both" />
            <TextField label="Company name" name="company_name" autoComplete="organization" required maxLength={120} />
            <SelectField label="Business category" name="business_category" options={CATEGORIES} placeholder="Choose one" required defaultValue="" />
            <div className="grid gap-4 sm:grid-cols-2"><TextField label="City" name="city" autoComplete="address-level2" maxLength={80} /><TextField label="Website (optional)" name="website" type="url" placeholder="https://" /></div>
            {trial && <SelectField label="State" name="state" options={STATES} placeholder="Choose one" required defaultValue="" />}
          </fieldset>
        )}
        {!trial && (
          <fieldset className="space-y-4 rounded-xl border bg-surface p-6"><legend className="float-left mb-4 w-full text-lg font-semibold">Billing details</legend>
            <div className="clear-both" />
            {canChooseQuantity ? <TextField label="Quantity" name="quantity" type="number" min={1} max={1000} value={quantity} onChange={(e) => setQuantity(Math.min(1000, Math.max(1, Number(e.target.value) || 1)))} /> : <input type="hidden" name="quantity" value={1} />}
            <TextField label="Name on invoice" name="billing_name" defaultValue={company?.name ?? name} autoComplete="organization" required maxLength={160} />
            <Field label="Address" htmlFor="address"><textarea id="address" name="address" rows={2} autoComplete="street-address" required maxLength={400} className="field" /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><SelectField label="State" name="state" options={STATES} placeholder="Choose one" required value={state} onChange={(e) => setState(e.target.value)} /><TextField label="PIN code" name="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} required /></div>
            <TextField label="GSTIN (optional)" name="gstin" defaultValue={company?.gstin} maxLength={15} hint="Add it to claim input tax credit." className="uppercase" />
          </fieldset>
        )}
      </div>
      <aside className="rounded-xl border bg-surface p-6 lg:sticky lg:top-6">
        <h2 className="text-lg">Summary</h2>
        {trial ? <p className="mt-3 text-sm">{planLabel}. Nothing to pay today, and no card needed.</p> : result.error ? <div className="mt-4"><Notice tone="danger">{result.error}</Notice></div> : !q ? <div className="mt-4 h-28 animate-pulse rounded-lg bg-sunken" aria-label="Loading price" /> : (
          <dl className="mt-4 space-y-2.5 text-sm tabular-nums" aria-live="polite">
            {q.lines.map((l) => <Row key={l.label} label={l.label} value={money(l.amount_minor, q.currency)} />)}
            {q.discount_minor > 0 && <Row label={`Coupon ${coupon.toUpperCase()}`} value={`−${money(q.discount_minor, q.currency)}`} />}
            {q.tax_minor > 0 && (state ? <Row label={q.tax_breakdown.igst_minor !== undefined ? `IGST ${rate}%` : `CGST ${rate / 2}% + SGST ${rate / 2}%`} value={money(q.tax_minor, q.currency)} /> : <Row label="GST" value={money(q.tax_minor, q.currency)} />)}
            <div className="flex justify-between border-t pt-3 text-lg font-bold"><dt>Total today</dt><dd data-testid="total">{money(q.total_minor, q.currency)}</dd></div>
          </dl>
        )}
        {!trial && (purchase.kind === "new" || purchase.kind === "activate") && (
          <div className="mt-5"><Field label="Coupon" htmlFor="coupon-input"><div className="flex gap-2"><input id="coupon-input" className="field uppercase" value={typed} onChange={(e) => { setTyped(e.target.value); setCouponError(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setCoupon(typed.trim()); } }} /><Button variant="secondary" onClick={() => setCoupon(typed.trim())}>Apply</Button></div></Field>{couponError && <p role="alert" className="mt-2 text-sm text-danger">{couponError}</p>}</div>
        )}
        {trial ? null : <label className="mt-5 flex gap-3 text-sm"><input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-brand" /><span>I accept the <Link href="/terms-and-conditions" target="_blank" className="text-link underline">Terms</Link> and <Link href="/refund-and-cancellation-policy" target="_blank" className="text-link underline">Refund Policy</Link></span></label>}
        <Submit size="lg" className="mt-5 w-full" disabled={!trial && !q}>{trial ? "Start trial" : "Continue to payment"}</Submit>
      </aside>
    </ActionForm>
  );
}
const Row = ({ label, value }: { label: string; value: string }) => <div className="flex justify-between gap-4"><dt className="text-muted">{label}</dt><dd className="whitespace-nowrap">{value}</dd></div>;
