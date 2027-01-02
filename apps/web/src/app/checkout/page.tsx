import { redirect } from "next/navigation";
import { ButtonLink, Notice } from "@/components/ui";
import { getCatalog, onSale, price } from "@/lib/catalog";
import { env } from "@/lib/env";
import { INTERVALS, isInterval } from "@/lib/format";
import { getUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { CheckoutForm } from "./checkout-form";

type Q = { plan?: string; interval?: string; trial?: string; workspace?: string; kind?: string; addon?: string };
export default async function Checkout({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const user = await getUser();
  if (!user) redirect("/signup");
  const { plans, features, addons } = await getCatalog();
  const db = await userClient();
  const tenant = q.workspace ? (await db.from("tenants").select("id, name, state, gstin, slug").eq("slug", q.workspace).maybeSingle()).data : null;
  const kind = tenant ? (["activate", "renewal", "change", "addon"].includes(q.kind ?? "") ? q.kind! : "activate") : "new";
  const plan = plans.find((p) => p.code === q.plan && !p.is_contact_sales);
  const interval = isInterval(q.interval) ? q.interval : "monthly";
  const addon = addons.find((a) => a.code === q.addon);
  const wrong = (kind === "addon" && (!addon || !onSale(addon, features))) || (["new", "activate", "change"].includes(kind) && (!plan || price(plan, interval) === undefined)) || (q.workspace && !tenant);
  if (wrong) return <div className="max-w-lg"><h1 className="text-2xl">Choose a plan first</h1><p className="mt-2 text-muted">This link doesn’t match anything we currently sell.</p><ButtonLink href="/pricing" className="mt-6">See plans</ButtonLink></div>;
  const { data: profile } = await db.from("profiles").select("full_name").eq("id", user.id).single();
  const pending = plan && kind !== "addon" ? features.filter((f) => f.category === "module" && f.release_status === "in_development" && plan.entitlements[f.key]) : [];
  const trial = kind === "new" && q.trial === "1" && !!plan && plan.trial_days > 0;
  const title = kind === "renewal" ? "Renew your subscription" : kind === "addon" ? `Add ${addon!.name.toLowerCase()}` : kind === "change" ? `Upgrade to ${plan!.name}` : trial ? `Start your ${plan!.trial_days}-day ${plan!.name} trial` : `Subscribe to ${plan!.name}`;
  return (
    <>
      <p className="eyebrow">{trial ? "Free trial" : "Review your plan"}</p><h1 className="text-[27px] md:text-[36px]">{title}</h1>
      {tenant ? <p className="mt-1.5 text-muted">For {tenant.name}</p> : <p className="mt-1.5 text-muted">{trial ? "No payment needed. When it ends, your workspace becomes read-only until you choose a plan." : "Your workspace is created as soon as payment is confirmed."}</p>}
      <div className="mt-5 max-w-3xl space-y-3">
        {env().PAYMENT_PROVIDER === "sandbox" && !trial && <Notice tone="warn" title="Test mode">No real money is charged. You’ll choose the payment result yourself.</Notice>}
        {pending.length > 0 && <Notice title="Not released yet">These modules in {plan!.name} are still in development: {pending.map((f) => f.name).join(", ")}.</Notice>}
      </div>
      <CheckoutForm trial={trial} name={profile?.full_name ?? ""} company={tenant ? { name: tenant.name, state: tenant.state ?? "", gstin: tenant.gstin ?? "" } : null}
        purchase={{ kind, tenant: tenant?.id, version: kind === "renewal" || kind === "addon" ? undefined : plan!.version_id, interval: kind === "renewal" || kind === "addon" ? undefined : interval, addon: kind === "addon" ? addon!.id : undefined, quantity: 1 }}
        planLabel={plan ? `${plan.name}, ${INTERVALS[interval].toLowerCase()}` : ""} canChooseQuantity={kind === "addon" && features.find((f) => f.key === addon!.feature_key)?.limit_type !== "boolean"} />
    </>
  );
}
