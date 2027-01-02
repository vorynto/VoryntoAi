import type { Tables } from "@/lib/database.types";
import { date, money } from "@/lib/format";
type Party = Record<string, string | undefined>;
export function InvoiceDocument({ invoice: i }: { invoice: Tables<"invoices"> }) {
  const seller = i.seller as Party, buyer = i.buyer as Party, tax = i.tax_breakdown as Record<string, number>, lines = i.lines as { label: string; amount_minor: number }[];
  const m = (v: number) => money(v, i.currency); const half = (tax.rate_bps ?? 0) / 200;
  return (
    <article className="rounded-xl border bg-white p-6 text-[#0b2536] sm:p-10 print:border-0 print:p-0">
      <header className="flex flex-wrap justify-between gap-6"><div><p className="text-xl font-bold">{seller.legal_name}</p>{seller.address && <p className="max-w-xs text-sm whitespace-pre-line">{seller.address}</p>}<p className="text-sm">{seller.state}</p>{seller.gstin && <p className="text-sm">GSTIN {seller.gstin}</p>}</div><div className="text-right"><h1 className="text-2xl">{seller.gstin ? "Tax invoice" : "Invoice"}</h1><p className="text-sm">{i.number}</p><p className="text-sm">{date(i.issued_at)}</p></div></header>
      <div className="mt-8 text-sm"><p className="font-semibold">Billed to</p><p>{buyer.name}</p><p className="max-w-xs whitespace-pre-line">{buyer.address}</p><p>{buyer.state} {buyer.pincode}</p>{buyer.gstin && <p>GSTIN {buyer.gstin}</p>}<p className="mt-1">Place of supply: {buyer.state}</p></div>
      <table className="mt-8 w-full text-sm tabular-nums"><thead><tr className="border-b border-[#0b2536] text-left"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead><tbody>{lines.map((l, n) => <tr key={n} className="border-b border-[#d3dddf]"><td className="py-2.5">{l.label}</td><td className="py-2.5 text-right">{m(l.amount_minor)}</td></tr>)}</tbody>
        <tfoot>{i.discount_minor > 0 && <Line l="Discount" v={`−${m(i.discount_minor)}`} />}{tax.cgst_minor !== undefined && <><Line l={`CGST ${half}%`} v={m(tax.cgst_minor)} /><Line l={`SGST ${half}%`} v={m(tax.sgst_minor!)} /></>}{tax.igst_minor !== undefined && <Line l={`IGST ${half * 2}%`} v={m(tax.igst_minor)} />}<tr className="text-lg font-bold"><td className="pt-3 text-right">Total paid</td><td className="pt-3 text-right">{m(i.total_minor)}</td></tr></tfoot></table>
    </article>
  );
}
/** The same sheet as an invoice, for money given back. */
export function CreditNoteDocument({ note: n }: { note: Tables<"credit_notes"> }) {
  const seller = n.seller as Party, buyer = n.buyer as Party, tax = n.tax_breakdown as Record<string, number>, m = (v: number) => money(v, n.currency), half = (tax.rate_bps ?? 0) / 200;
  return (
    <article className="rounded-xl border bg-white p-6 text-[#0b2536] sm:p-10 print:border-0 print:p-0">
      <header className="flex flex-wrap justify-between gap-6"><div><p className="text-xl font-bold">{seller.legal_name}</p>{seller.address && <p className="max-w-xs text-sm whitespace-pre-line">{seller.address}</p>}<p className="text-sm">{seller.state}</p>{seller.gstin && <p className="text-sm">GSTIN {seller.gstin}</p>}</div><div className="text-right"><h1 className="text-2xl">Credit note</h1><p className="text-sm">{n.number}</p><p className="text-sm">{date(n.issued_at)}</p></div></header>
      <div className="mt-8 text-sm"><p className="font-semibold">Issued to</p><p>{buyer.name}</p><p className="max-w-xs whitespace-pre-line">{buyer.address}</p><p>{buyer.state} {buyer.pincode}</p>{buyer.gstin && <p>GSTIN {buyer.gstin}</p>}<p className="mt-1">Against invoice {n.invoice_number} of {date(n.invoice_date)}</p></div>
      <table className="mt-8 w-full text-sm tabular-nums"><thead><tr className="border-b border-[#0b2536] text-left"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead><tbody><tr className="border-b border-[#d3dddf]"><td className="py-2.5">Refund against invoice {n.invoice_number}</td><td className="py-2.5 text-right">{m(n.taxable_minor)}</td></tr></tbody>
        <tfoot>{tax.cgst_minor !== undefined && <><Line l={`CGST ${half}%`} v={m(tax.cgst_minor)} /><Line l={`SGST ${half}%`} v={m(tax.sgst_minor!)} /></>}{tax.igst_minor !== undefined && <Line l={`IGST ${half * 2}%`} v={m(tax.igst_minor)} />}<tr className="text-lg font-bold"><td className="pt-3 text-right">Total refunded</td><td className="pt-3 text-right">{m(n.total_minor)}</td></tr></tfoot></table>
    </article>
  );
}
const Line = ({ l, v }: { l: string; v: string }) => <tr><td className="pt-2 text-right">{l}</td><td className="pt-2 text-right">{v}</td></tr>;
