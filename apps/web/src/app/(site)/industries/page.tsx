import Link from "next/link";
import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { industries } from "@/lib/content/industries";
export const metadata = { title: "Industries", description: "How the platform supports marketing in fifteen industries.", alternates: { canonical: "/industries" } };
export default function Industries() {
  return (<><PageIntro title="Marketing works differently in every trade" /><Section className="pt-8!"><ul className="grid gap-px overflow-hidden rounded-xl border bg-line sm:grid-cols-2 lg:grid-cols-3">{industries.map((i) => <li key={i.slug} className="bg-surface"><Link href={`/industries/${i.slug}`} className="block h-full p-6 hover:bg-tint"><h2 className="text-lg">{i.name}</h2><p className="mt-1.5 text-sm text-muted">{i.headline}</p></Link></li>)}</ul></Section><CallToAction /></>);
}
