import { PageIntro } from "@/components/site/bits";
import { Badge } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { checkHealth } from "@/lib/health";
export const metadata = { title: "System status", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Status() {
  const h = await checkHealth();
  return <><PageIntro eyebrow="System status" title={h.ok ? "Everything is working" : "We’re having trouble right now"}><p>Checked live at {dateTime(new Date())}.</p></PageIntro><div className="wrap pb-20"><ul className="grid gap-4 md:grid-cols-3">{Object.entries(h.checks).map(([k, ok]) => <li key={k} className="card"><h2 className="mb-2.5 text-[19px]">{k}</h2><Badge tone={ok ? "good" : "danger"}>{ok ? "Working" : "Not responding"}</Badge></li>)}</ul></div></>;
}
