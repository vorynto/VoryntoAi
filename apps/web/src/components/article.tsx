import { blocks, links } from "@/lib/support";
const Words = ({ text }: { text: string }) => links(text).map((p, i) => (p.href ? <a key={i} href={p.href} rel={p.href.startsWith("/") ? undefined : "noreferrer"} className="text-link underline">{p.text}</a> : p.text));
export const ArticleBody = ({ body }: { body: string }) => <div className="space-y-4 leading-relaxed">{blocks(body).map((b, i) => (
  b.type === "heading" ? <h2 key={i} className="pt-3 text-xl">{b.text}</h2> : b.type === "text" ? <p key={i} className="whitespace-pre-line"><Words text={b.text} /></p>
    : b.type === "steps" ? <ol key={i} className="list-decimal space-y-2 pl-5">{b.items.map((x, n) => <li key={n}><Words text={x} /></li>)}</ol> : <ul key={i} className="list-disc space-y-2 pl-5">{b.items.map((x, n) => <li key={n}><Words text={x} /></li>)}</ul>))}</div>;
