import { ArticleBody } from "@/components/article";
import { CallToAction, PageIntro } from "@/components/site/bits";
import { toPairs } from "@/lib/content/words";
import { getWords } from "@/lib/site";
export const metadata = { title: "About", alternates: { canonical: "/about" } };
export default async function About() {
  const t = await getWords("about");
  return (<><PageIntro eyebrow="About" title={t.title!}><p>{t.intro}</p></PageIntro>
    <div className="wrap"><div className="grid gap-4 md:grid-cols-3">{toPairs(t.points!).map(([h, d]) => <div key={h} className="card"><h2 className="text-xl">{h}</h2><p className="mt-2 text-muted">{d}</p></div>)}</div>{t.story && <div className="mt-14 max-w-2xl"><ArticleBody body={t.story} /></div>}</div><CallToAction /></>);
}
