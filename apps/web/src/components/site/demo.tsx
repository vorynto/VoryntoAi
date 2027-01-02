import { TileIcon } from "../icon";
import { ButtonLink } from "../ui";
import { CallToAction, PageIntro, Section } from "./bits";
import { PlanRun } from "./plan-run";
export const DemoPage = ({ title, eyebrow }: { title: string; eyebrow: string }) => (
  <><PageIntro eyebrow={eyebrow} title={title}><p>Watch a goal turn into work, and approve the spending yourself. It’s an example, so nothing is sent or spent.</p></PageIntro>
    <div className="wrap"><PlanRun /></div>
    <Section title="Then see the real thing."><ul className="grid gap-4 md:grid-cols-3">
      <li className="card"><TileIcon name="plus" /><h3 className="mt-3.5 text-[21px]">New customer</h3><p className="mt-2 mb-4 text-muted">Create an account, choose a plan and set up your brand.</p><ButtonLink href="/signup">Create an account</ButtonLink></li>
      <li className="card"><TileIcon name="analytics" /><h3 className="mt-3.5 text-[21px]">Your workspace</h3><p className="mt-2 mb-4 text-muted">Already a customer? Carry on where you stopped.</p><ButtonLink href="/app" variant="secondary">Open workspace</ButtonLink></li>
      <li className="card"><TileIcon name="whatsapp" /><h3 className="mt-3.5 text-[21px]">Guided demo</h3><p className="mt-2 mb-4 text-muted">We show you around with your own brand, and answer questions.</p><ButtonLink href="/book-a-demo" variant="secondary">Book a demo</ButtonLink></li></ul></Section><CallToAction /></>
);
