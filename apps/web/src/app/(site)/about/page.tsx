import { CallToAction, PageIntro, Section } from "@/components/site/bits";
export const metadata = { title: "About", alternates: { canonical: "/about" } };
export default function About() {
  return (<><PageIntro title="A marketing department for companies that don’t have one"><p>Vorynto Pvt. Ltd. is building one place where a business owner sets the goal and the budget, and specialised AI agents do the preparation.</p></PageIntro>
    <Section className="pt-8!"><div className="grid gap-10 md:grid-cols-3">{[["People decide","AI prepares work. People approve what is published, spent and sent."],["Claims need proof","We label what is live and what is not, and we do not publish invented results or testimonials."],["Your data is yours","It is kept apart from every other company’s and never used to train shared models without written permission."]].map(([t, d]) => <div key={t} className="border-t-2 border-brand pt-4"><h2 className="text-xl">{t}</h2><p className="mt-2 text-muted">{d}</p></div>)}</div></Section><CallToAction /></>);
}
