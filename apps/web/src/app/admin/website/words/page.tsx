import Link from "next/link";
import { PageHeader, Panel } from "@/components/ui";
import { wordsPages } from "@/lib/content/words";
import { requireStaff } from "@/lib/session";
import { State } from "../parts";
export const metadata = { title: "Words on the built-in pages" };
export default async function Words() {
  const { db } = await requireStaff("website.edit"); const { data, error } = await db.from("site_docs").select("id, slug, version, live_version, archived").eq("kind", "words"); if (error) throw new Error(error.message);
  return (<><Link href="/admin/website" className="text-sm font-semibold text-link">Website and blog</Link><div className="mt-2"><PageHeader title="Words on the built-in pages" description="Choose a page to change what it says." /></div><div className="grid gap-5">{[...new Set(wordsPages.map((p) => p.group))].map((g) => <Panel key={g} title={g}><ul className="-my-3 divide-y">{wordsPages.filter((p) => p.group === g).map((p) => <li key={p.key}><Link href={`/admin/website/words/${p.key}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-link"><span className="font-medium">{p.name}</span><span className="flex gap-2"><State words d={data.find((d) => d.slug === p.key)} /></span></Link></li>)}</ul></Panel>)}</div></>);
}
