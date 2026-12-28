import "server-only";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { cache } from "react";
import type { Interval } from "./format";
import { anonClient } from "./supabase/server";

export type Feature = {
  key: string; name: string; description: string; limit_type: "boolean" | "monthly" | "daily" | "lifetime" | "concurrent" | "storage";
  unit: string; category: "module" | "workspace" | "usage" | "capability"; requires_feature: string | null;
  release_status: "available" | "beta" | "in_development"; sort_order: number;
};
export type Plan = {
  code: string; name: string; description: string; version_id: string; is_recommended: boolean; is_contact_sales: boolean; trial_days: number;
  prices: { interval: Interval; currency: string; amount_minor: number }[];
  entitlements: Record<string, { unlimited: boolean; limit: number | null }>;
};
export type Addon = { id: string; code: string; name: string; description: string; feature_key: string; units: number; billing: "recurring" | "one_time"; amount_minor: number; currency: string };
export type Branding = { product_name: string; primary: string; secondary: string; support_email: string; sales_email: string; phone: string; announcement: string };
export type Catalog = { plans: Plan[]; features: Feature[]; addons: Addon[]; settings: { branding: Branding } };

export const CATALOG_TAG = "catalog";
const load = unstable_cache(
  async () => {
    const { data, error } = await anonClient().rpc("get_public_catalog");
    if (error) throw new Error(`Catalog unavailable: ${error.message}`);
    return data as unknown as Catalog;
  },
  ["public-catalog"],
  { tags: [CATALOG_TAG], revalidate: 300 },
);
/** Prices, limits and branding shown anywhere on the site come from here, which reads the billing tables. */
export const getCatalog = cache(async () => {
  await connection(); // read at request time so a build never needs a database
  return load();
});
/** An add-on for an unreleased module, or for a quota that can't be used yet, is listed but not sold. The database refuses the order too. */
export const onSale = (a: Addon, features: Feature[]) => {
  const f = features.find((x) => x.key === a.feature_key);
  return f?.release_status !== "in_development" && !features.some((x) => x.category === "module" && x.release_status === "in_development" && x.key === f?.requires_feature);
};
export const price = (p: Plan, interval: Interval) => p.prices.find((x) => x.interval === interval && x.currency === "INR")?.amount_minor;

export function limitLabel(f: Pick<Feature, "limit_type" | "unit">, e: { unlimited: boolean; limit: number | null } | undefined) {
  if (!e) return null;
  if (f.limit_type === "boolean") return "Included";
  if (e.unlimited) return "Unlimited";
  const n = e.limit ?? 0;
  if (f.unit === "MB") return n >= 1024 ? `${Math.round(n / 1024)} GB` : `${n} MB`;
  return `${new Intl.NumberFormat("en-IN").format(n)}${f.limit_type === "monthly" ? " / month" : ""}`;
}
