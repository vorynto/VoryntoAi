"use client";
import { useState } from "react";
export function BrandScope({ brands, selected }: { brands: { id: string; name: string }[]; selected?: string[] }) {
  const [some, setSome] = useState(!!selected);
  if (!brands.length) return <input type="hidden" name="scope" value="all" />;
  return <fieldset className="space-y-2 text-sm"><legend className="mb-1.5 font-medium">Brand access</legend>
    <label className="flex gap-2"><input type="radio" name="scope" value="all" checked={!some} onChange={() => setSome(false)} className="accent-brand" />All brands, including new ones</label>
    <label className="flex gap-2"><input type="radio" name="scope" value="some" checked={some} onChange={() => setSome(true)} className="accent-brand" />Only these</label>
    {some && <div className="ml-6 grid gap-1.5">{brands.map((b) => <label key={b.id} className="flex gap-2"><input type="checkbox" name="brands" value={b.id} defaultChecked={selected?.includes(b.id)} className="accent-brand" />{b.name}</label>)}</div>}</fieldset>;
}
