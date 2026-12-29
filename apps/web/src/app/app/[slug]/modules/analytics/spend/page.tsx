import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Empty, Notice, PageHeader, Panel, SelectField, Table, TextField } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { date, money } from "@/lib/format";
import { fromPaise, label, SOURCES } from "@/lib/leads";
import { SPEND_SOURCES } from "@/lib/report";
import { deleteSpend, saveSpend } from "../actions";
import { brandsOf, spender } from "../data";
export const metadata = { title: "Advertising spend" };
export default async function Spend({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { slug } = await params; const { edit } = await searchParams; const w = await spender(slug); const base = `/app/${slug}/modules/analytics`;
  const [brands, { data, error }] = await Promise.all([brandsOf(w), w.db.from("ad_spend").select("id, brand_id, source, campaign, from_day, to_day, amount_minor").eq("tenant_id", w.tenant.id).order("from_day", { ascending: false }).order("id").limit(200)]); if (error) throw new Error(error.message);
  const e = data.find((x) => x.id === edit); const today = indiaDay(new Date()); const brandName = (id: string) => brands.find((b) => b.id === id)?.name ?? "";
  return (
    <><Link href={base} className="text-sm font-semibold text-link">Analytics</Link><div className="mt-2"><PageHeader title="Advertising spend" description="Type in what you spent, and the report works out what each lead cost. Use the same campaign name as your leads to match them up." /></div>
      <div className="grid gap-5">
        <Panel title={e ? "Change this entry" : "Add spend"}>{brands.length ? <ActionForm key={e?.id ?? "new"} action={saveSpend} resetOnOk className="max-w-2xl">
          <input type="hidden" name="slug" value={slug} />{e && <input type="hidden" name="entry" value={e.id} />}
          <div className="grid gap-4 sm:grid-cols-2">
            {brands.length > 1 ? <SelectField label="Brand" name="brand" defaultValue={e?.brand_id ?? brands[0]!.id} options={brands.map((b) => ({ value: b.id, label: b.name }))} /> : <input type="hidden" name="brand" value={brands[0]!.id} />}
            <SelectField label="Where it was spent" name="source" defaultValue={e?.source ?? "meta_ads"} options={SPEND_SOURCES.map((s) => ({ value: s, label: SOURCES[s] }))} />
            <TextField label="Amount in rupees" name="amount" inputMode="decimal" required defaultValue={e ? fromPaise(e.amount_minor) : ""} hint="Decide whether to include GST, and keep to it." />
            <TextField label="Campaign (optional)" name="campaign" maxLength={120} defaultValue={e?.campaign} />
            <TextField label="First day" name="from" type="date" required max={today} defaultValue={e?.from_day ?? `${today.slice(0, 7)}-01`} />
            <TextField label="Last day" name="to" type="date" required max={today} defaultValue={e?.to_day ?? today} />
          </div>
          <div className="mt-5 flex flex-wrap gap-3"><Submit>{e ? "Save changes" : "Add spend"}</Submit>{e && <ButtonLink variant="ghost" href={`${base}/spend`}>Cancel</ButtonLink>}</div>
        </ActionForm> : <Notice>Add a brand first, under Brands and projects.</Notice>}</Panel>
        <Panel title="Entries" description={data.length === 200 ? "The newest 200 are listed. Reports count all of them." : undefined}>{data.length ? <Table head={["Period", "Where", "Campaign", ...(brands.length > 1 ? ["Brand"] : []), "Amount", ""]}>{data.map((x) => <tr key={x.id}>
          <td className="whitespace-nowrap">{x.from_day === x.to_day ? date(x.from_day) : `${date(x.from_day)} to ${date(x.to_day)}`}</td><td>{label(SOURCES, x.source)}</td><td className="break-words">{x.campaign || "–"}</td>{brands.length > 1 && <td className="break-words">{brandName(x.brand_id)}</td>}<td className="whitespace-nowrap">{money(x.amount_minor)}</td>
          <td><div className="flex items-start justify-end gap-1"><ButtonLink size="sm" variant="ghost" href={`${base}/spend?edit=${x.id}`}>Change</ButtonLink><ActionForm action={deleteSpend} confirm={`Delete this ${money(x.amount_minor)} entry? Reports will stop counting it.`}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="entry" value={x.id} /><Submit size="sm" variant="ghost">Delete</Submit></ActionForm></div></td></tr>)}</Table>
          : <Empty title="Nothing entered yet">Until you add spend, the report can’t show what a lead costs you.</Empty>}</Panel>
      </div></>
  );
}
