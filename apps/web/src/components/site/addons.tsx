import { onSale, type Addon, type Feature } from "@/lib/catalog";
import { money } from "@/lib/format";
export const AddonCards = ({ addons, features, action }: { addons: Addon[]; features: Feature[]; action: (a: Addon, sold: boolean) => React.ReactNode }) => (
  <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{addons.map((a) => { const sold = onSale(a, features); return (
    <li key={a.id} className="card flex flex-col"><h2 className="text-[19px]">{a.name}</h2><p className="mt-2 flex-1 text-sm text-muted">{a.description}</p><p className="mt-4 text-2xl font-bold tracking-[-0.045em] tabular-nums">{money(a.amount_minor, a.currency)}<span className="text-sm font-normal tracking-normal text-muted"> / {a.billing === "recurring" ? "month" : "pack"}</span></p><div className="mt-4 text-sm">{action(a, sold)}</div></li>); })}</ul>
);
