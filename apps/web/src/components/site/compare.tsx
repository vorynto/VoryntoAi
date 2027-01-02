import { ReleaseBadge, cx } from "@/components/ui";
import { limitLabel, type Feature, type Plan } from "@/lib/catalog";
/** Every plan beside every other, straight from the billing tables. */
export function Compare({ plans, features, groups }: { plans: Plan[]; features: Feature[]; groups: readonly (readonly [string, string])[] }) {
  return (
    <div className="card overflow-x-auto" tabIndex={0} role="group" aria-label="Plan comparison">
      <table className="w-full min-w-2xl text-sm tabular-nums">
        <thead><tr className="border-b text-left text-xs tracking-[0.06em] text-muted uppercase"><th scope="col" className="px-3.5 py-3 font-semibold">Service</th>{plans.map((p) => <th key={p.code} scope="col" className="px-3.5 py-3 font-semibold">{p.name}</th>)}</tr></thead>
        {groups.map(([title, cat]) => (
          <tbody key={cat}>{groups.length > 1 && <tr><th scope="rowgroup" colSpan={plans.length + 1} className="px-3.5 pt-7 pb-2 text-left font-semibold text-link">{title}</th></tr>}
            {features.filter((f) => f.category === cat).map((f) => <tr key={f.key} className="border-b last:border-0"><th scope="row" className="px-3.5 py-3 text-left font-medium">{f.name}{f.release_status !== "available" && <span className="ml-2"><ReleaseBadge status={f.release_status} /></span>}</th>{plans.map((p) => { const l = limitLabel(f, p.entitlements[f.key]); return <td key={p.code} className={cx("px-3.5 py-3", !l && "text-muted")}>{l === "Included" ? <span className="pill">Included</span> : (l ?? "Not included")}</td>; })}</tr>)}
          </tbody>
        ))}
      </table>
    </div>
  );
}
