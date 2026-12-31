import { ArticleBody } from "@/components/article";
import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { toPairs } from "@/lib/content/words";
import { getWords } from "@/lib/site";
export const metadata = { title: "About", alternates: { canonical: "/about" } };
export default async function About() {
  const t = await getWords("about");
  return (<><PageIntro title={t.title!}><p>{t.intro}</p></PageIntro>
    <Section className="pt-8!"><div className="grid gap-10 md:grid-cols-3">{toPairs(t.points!).map(([h, d]) => <div key={h} className="border-t-2 border-brand pt-4"><h2 className="text-xl">{h}</h2><p className="mt-2 text-muted">{d}</p></div>)}</div>{t.story && <div className="mt-14 max-w-2xl"><ArticleBody body={t.story} /></div>}</Section><CallToAction /></>);
}
