import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { TileIcon, type IconName } from "@/components/icon";
import { ButtonLink } from "@/components/ui";
export const metadata = { title: "Case studies", description: "Example workflows. Customer stories are added only when they’re real and agreed.", alternates: { canonical: "/case-studies" } };
const flows: [IconName, string, string[]][] = [["creative", "A weekend offer", ["Describe the offer once", "Pick a poster and fix anything", "Make the story and WhatsApp sizes", "Get it approved and schedule it"]], ["crm", "An enquiry that isn’t forgotten", ["A form on your landing page brings a lead", "It goes to the next person in turn", "An email follows if nobody calls", "You see which channel brought the sale"]], ["meta", "An ad with a limit", ["Write the ad and a daily budget", "Someone allowed to spend approves it", "Run it and enter the results", "See if it paid, and when it’s too early to tell"]]];
export default function CaseStudies() {
  return (<><PageIntro eyebrow="Case studies" title="Case studies"><p>Example workflows, not customer claims. Real stories will appear here once customers agree to share them.</p></PageIntro>
    <div className="wrap"><ul className="grid gap-4 md:grid-cols-3">{flows.map(([icon, t, steps]) => <li key={t} className="card"><TileIcon name={icon} /><p className="mt-3.5 mb-2"><span className="pill">Example</span></p><h2 className="text-[21px]">{t}</h2><ol className="mt-4 grid gap-2.5 text-sm">{steps.map((s, n) => <li key={s} className="item"><span className="avatar tabular-nums">{n + 1}</span>{s}</li>)}</ol></li>)}</ul></div>
    <Section><ButtonLink href="/demo">Explore the demo</ButtonLink></Section><CallToAction /></>);
}
