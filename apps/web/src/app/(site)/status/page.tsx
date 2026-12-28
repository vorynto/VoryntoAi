import { PageIntro } from "@/components/site/bits";
import { Badge } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { checkHealth } from "@/lib/health";
export const metadata = { title: "System status", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Status() {
  const h = await checkHealth();
  return <><PageIntro title={h.ok ? "Everything is working" : "We’re having trouble right now"}><p>Checked live at {dateTime(new Date())}.</p></PageIntro><div className="wrap pt-4 pb-20"><ul className="max-w-xl divide-y rounded-xl border bg-surface">{Object.entries(h.checks).map(([k, ok]) => <li key={k} className="flex justify-between px-5 py-4"><span className="font-medium">{k}</span><Badge tone={ok ? "good" : "danger"}>{ok ? "Working" : "Not responding"}</Badge></li>)}</ul></div></>;
}
