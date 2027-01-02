import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/site/bits";
import { buttonClass, TextField } from "@/components/ui";
import { getHelp } from "@/lib/help";
import { getWords, searchWords } from "@/lib/site";
import { findArticles, SECTIONS, type Article } from "@/lib/support";
type P = { searchParams: Promise<{ q?: string | string[] }> };
export async function generateMetadata({ searchParams }: P): Promise<Metadata> { return { ...(await words()), ...((await searchParams).q && { robots: { index: false } }) }; }
const words = searchWords("help-center", "/help-center");
const Item = ({ a }: { a: Article }) => <li className="py-4"><Link href={`/help-center/${a.slug}`} className="font-semibold text-link">{a.title}</Link>{a.summary && <p className="mt-1 text-muted">{a.summary}</p>}</li>;
export default async function Help({ searchParams }: P) {
  const q = String((await searchParams).q ?? "").trim().slice(0, 100); const all = await getHelp().catch((e: Error) => { console.error(e.message); return null; }); const found = q && all ? findArticles(all, q) : [];
  const t = await getWords("help-center");
  return (<><PageIntro eyebrow="Help" title={t.title!}>{t.intro}</PageIntro>
    <div className="wrap pb-20"><form role="search" className="flex max-w-2xl items-end gap-3"><div className="min-w-0 flex-1"><TextField label="Search" name="q" type="search" defaultValue={q} maxLength={100} /></div><button type="submit" className={buttonClass()}>Search</button></form>
      {!all ? <p className="mt-10 text-muted">The articles aren’t available right now. Try again in a few minutes.</p> : q ? <section className="mt-10 max-w-2xl"><h2 className="text-2xl">{found.length ? `Results for “${q}”` : `Nothing found for “${q}”`}</h2>{found.length ? <ul className="mt-3 divide-y">{found.map((a) => <Item key={a.slug} a={a} />)}</ul> : <p className="mt-3 text-muted">Try fewer or different words.</p>}<p className="mt-6"><Link href="/help-center" className="font-semibold text-link">See every article</Link></p></section>
        : <div className="mt-10 grid gap-4 md:grid-cols-2">{Object.entries(SECTIONS).map(([k, name]) => { const rows = all.filter((a) => a.section === k); return rows.length > 0 && <section key={k} className="card"><h2 className="text-[21px]">{name}</h2><ul className="mt-3 divide-y">{rows.map((a) => <Item key={a.slug} a={a} />)}</ul></section>; })}</div>}
      <p className="mt-12 border-t pt-6 text-muted">Still stuck? Customers can <Link href="/app" className="font-semibold text-link">open a ticket from their workspace</Link>. Anyone else can <Link href="/contact" className="font-semibold text-link">contact us</Link>.</p></div></>);
}
