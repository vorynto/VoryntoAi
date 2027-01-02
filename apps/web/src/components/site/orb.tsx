import { TileIcon, type IconName } from "../icon";
/** The moving network from the design. Decoration only, so it says nothing that isn't said in words elsewhere. */
const nodes: [IconName, string, string][] = [["creative", "Creative", "top-[12%] left-[10%]"], ["video", "Video", "top-[15%] right-[8%]"], ["meta", "Ads", "top-[45%] left-[4%]"], ["social", "Social", "top-[45%] right-[4%]"], ["whatsapp", "WhatsApp", "bottom-[13%] left-[12%]"], ["analytics", "Analytics", "right-[9%] bottom-[13%]"]];
export const Orb = ({ letter }: { letter: string }) => (
  <div className="hero-visual" role="img" aria-label="A network of specialist marketing agents around one orchestrator"><div className="orbit" /><div className="orbit o2" /><div className="orbit o3" /><div className="core"><span>{letter}</span></div>
    {nodes.map(([icon, name, at]) => <div key={name} className={`node ${at}`}><TileIcon name={icon} />{name}</div>)}<div className="absolute bottom-3 px-3 text-center text-xs text-muted">Master orchestrator · connected specialist agents</div></div>
);
