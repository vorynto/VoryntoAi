import { arrange, buildPalette, format, OBJECTIVES, renderSvg, TEMPLATES } from "@vorynto/poster";
import { Badge, PageHeader } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { number } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import "@/lib/studio"; // sets where the fonts are
export const metadata = { title: "Creative Templates" };
const SHAPES = ["instagram_square", "instagram_story"].map((k) => format(k)).filter((f) => f !== undefined);
const PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="g" x2="0.6" y2="1"><stop stop-color="#94a3b8"/><stop offset="1" stop-color="#334155"/></linearGradient></defs><path fill="url(#g)" d="M0 0h100v100H0z"/></svg>')}`;
const WORDS = { eyebrow: "This week", headline: "Your headline goes here", subhead: "One line that explains the offer.", points: "•  First point\n•  Second point", offer: "20% OFF", when: "Saturday, 10 am to 6 pm", where: "Your shop, your street", cta: "Call today", contact: "98400 00000" };
export default async function Templates() {
  const { db } = await requireStaff("knowledge.manage"); const [{ data, error }, { settings }] = await Promise.all([db.rpc("admin_template_use"), getCatalog()]); if (error) throw new Error(error.message);
  const used = data as Record<string, number>, palette = buildPalette(settings.branding.primary, null), goals = (o: (typeof TEMPLATES)[number]["objectives"]) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => OBJECTIVES[k as keyof typeof OBJECTIVES]).join(", ");
  return (<><PageHeader title="Creative Templates" description="The poster layouts the designer picks from. Each one is redrawn in the customer’s own colours, words and size." />
    <ul className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-3">{TEMPLATES.map((t) => <li key={t.id} className="card"><div className="flex items-end justify-center gap-3">{SHAPES.map((f) => { const d = arrange({ words: WORDS, format: f.key, template: t.id, brandName: "Your brand", palette, logo: null, photo: t.photo === "required" ? { id: "00000000-0000-0000-0000-000000000000" } : null });
      // eslint-disable-next-line @next/next/no-img-element -- drawn here, so there is nothing to optimise
      return <img key={f.key} alt={`${t.name}, ${f.name}, with sample words`} width={f.width} height={f.height} className={`h-auto rounded-md border ${f.height > f.width ? "w-1/3" : "w-3/5"}`} src={`data:image/svg+xml;base64,${Buffer.from(renderSvg(d, () => PHOTO)).toString("base64")}`} />; })}</div>
      <div className="mt-4 flex items-center justify-between gap-3"><h2 className="text-lg">{t.name}</h2>{t.photo === "required" ? <Badge>Needs a photo</Badge> : null}</div><p className="mt-1 text-sm text-muted">Best for: {goals(t.objectives)}.{t.latinOnly ? " English only." : ""}</p><p className="mt-1 text-sm text-muted">{used[t.id] ? `Used in ${number(used[t.id]!)} ${used[t.id] === 1 ? "poster" : "posters"} in the last 30 days.` : "Not used in the last 30 days."}</p></li>)}</ul></>);
}
