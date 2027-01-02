/* eslint-disable @next/next/no-img-element -- pictures come from our own route, already resized */
import type { CSSProperties, ReactNode } from "react";
import { buttonHref, fullNumber, inkOn, pageColor, type PageContent, type Section } from "@/lib/landing";
import { cx } from "./ui";
/** The page a visitor sees. The editor's preview draws the same thing, so its layout follows its own width, not the window's. */
export function LandingPage({ content, brand, picture, form, report }: { content: PageContent; brand: { name: string; company: string; color: string | null; logo: string | null }; picture: (id: string, width: number) => string; form: ReactNode; /** Where visitors report it. Left out in the editor. */ report?: string }) {
  const color = pageColor(content.color, brand.color); const ink = inkOn(color);
  const button = (s: Section, inverse?: boolean) => { const href = buttonHref(s); return s.button && href && <a href={href} data-track={s.action === "form" ? undefined : ""} {...(s.action === "link" || s.action === "whatsapp" ? { target: "_blank", rel: "noreferrer noopener" } : {})} className={cx("inline-flex max-w-full items-center justify-center rounded-lg px-6 py-3.5 text-center font-semibold break-words hover:opacity-90", !inverse && "bg-action text-on-action")} style={inverse ? { background: ink, color: ink === "#ffffff" ? "#16191d" : "#ffffff" } : undefined}>{s.button}</a>; };
  const words = (t: string, c = "") => t && <p className={cx("max-w-[65ch] break-words whitespace-pre-line", c)}>{t}</p>;
  const wrap = "mx-auto w-full max-w-5xl px-5 @2xl:px-8"; const title = (s: Section) => s.heading && <h2 className="text-2xl break-words @2xl:text-3xl">{s.heading}</h2>;
  const img = (id: string, alt: string, c: string, w: number, eager?: boolean) => <img src={picture(id, w)} alt={alt} loading={eager ? undefined : "lazy"} className={c} />;

  const draw = (s: Section, i: number) => {
    const items = s.items.filter((x) => x.title || x.text || x.image);
    if (s.type === "hero") return <div style={{ background: color, color: ink }}><div className={cx(wrap, "grid items-center gap-8 py-12 @2xl:py-20", s.image && "@3xl:grid-cols-2 @3xl:gap-12")}><div>{i === 0 ? <h1 className="text-4xl leading-[1.1] break-words @2xl:text-5xl">{s.heading}</h1> : <h2 className="text-3xl break-words @2xl:text-4xl">{s.heading}</h2>}{words(s.text, "mt-5 text-lg")}{s.button && buttonHref(s) && <div className="mt-8">{button(s, true)}</div>}</div>{s.image && img(s.image, "", "max-h-[28rem] w-full rounded-xl object-cover", 1200, i === 0)}</div></div>;
    if (s.type === "cta") return s.heading || s.text ? <div className="bg-tint"><div className={cx(wrap, "py-12 @2xl:py-16")}>{title(s)}{words(s.text, "mt-3 text-lg")}<div className="mt-6 empty:hidden">{button(s)}</div></div></div> : null;
    if (s.type === "form") return <div id="enquiry" className="scroll-mt-4 bg-sunken"><div className={cx(wrap, "grid gap-8 py-12 @2xl:py-16 @3xl:grid-cols-2")}><div>{title(s)}{words(s.text, "mt-3 text-muted")}</div><div className="rounded-xl border bg-surface p-5 @2xl:p-7">{form}</div></div></div>;
    let body: ReactNode = null;
    if (s.type === "text") body = <div className={cx("grid items-center gap-8", s.image && "@3xl:grid-cols-2 @3xl:gap-12")}><div>{title(s)}{words(s.text, "mt-4")}<div className="mt-6 empty:hidden">{button(s)}</div></div>{s.image && img(s.image, "", "max-h-96 w-full rounded-xl object-cover", 1200)}</div>;
    else if (!items.length) return null;
    else body = <>{title(s)}{words(s.text, "mt-3 text-muted")}<div className={cx("first:mt-0", (s.heading || s.text) && "mt-8")}>{
      s.type === "features" ? <ul className="grid gap-x-10 gap-y-6 @2xl:grid-cols-2">{items.map((x, k) => <li key={k} className="border-t-2 border-brand pt-3"><h3 className="text-lg break-words">{x.title}</h3>{words(x.text, "mt-1 text-muted")}</li>)}</ul>
      : s.type === "products" ? <ul className="grid gap-6 @xl:grid-cols-2 @4xl:grid-cols-3">{items.map((x, k) => <li key={k} className="overflow-hidden rounded-xl border">{x.image && img(x.image, x.title, "aspect-[4/3] w-full object-cover", 800)}<div className="p-5"><h3 className="text-lg break-words">{x.title}</h3>{x.note && <p className="mt-1 font-semibold break-words text-link">{x.note}</p>}{words(x.text, "mt-2 text-sm text-muted")}</div></li>)}</ul>
      : s.type === "photos" ? <ul className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3">{items.filter((x) => x.image).map((x, k) => <li key={k}>{img(x.image!, x.title, "aspect-[4/3] w-full rounded-lg object-cover", 800)}{x.title && <p className="mt-1.5 text-sm break-words text-muted">{x.title}</p>}</li>)}</ul>
      : s.type === "testimonials" ? <ul className="grid gap-8 @2xl:grid-cols-2">{items.map((x, k) => <li key={k}><blockquote className="text-lg break-words whitespace-pre-line">“{x.text}”</blockquote><p className="mt-3 text-sm break-words"><span className="font-semibold">{x.title}</span>{x.note && <span className="text-muted">{x.title && ", "}{x.note}</span>}</p></li>)}</ul>
      : <div className="max-w-3xl divide-y border-y">{items.map((x, k) => <details key={k} className="py-4"><summary className="font-semibold break-words">{x.title}</summary>{words(x.text, "mt-2 text-muted")}</details>)}</div>}</div></>;
    return <div className={cx(wrap, "py-12 @2xl:py-16")}>{body}</div>;
  };
  return (
    <div className="customer-page @container min-h-full" style={{ "--brand": color, "--action": color, "--on-action": ink } as CSSProperties}>
      <header className={cx(wrap, "flex items-center justify-between gap-4 py-4")}>{brand.logo ? <img src={picture(brand.logo, 480)} alt={brand.name} className="max-h-12 max-w-[60%] object-contain" /> : <span className="text-lg font-bold break-words">{brand.name}</span>}{content.phone && <a href={`tel:+${fullNumber(content.phone)}`} data-track="" className="font-semibold whitespace-nowrap">{content.phone}</a>}</header>
      <main>{content.sections.map((s, i) => <section key={i}>{draw(s, i)}</section>)}</main>
      <footer className="border-t"><div className={cx(wrap, "py-8 text-sm break-words text-muted")}>{brand.name}{brand.company !== brand.name && `, ${brand.company}`}{report && <a href={report} rel="nofollow" className="mt-2 block w-fit underline">Report this page</a>}</div></footer>
      {content.whatsapp && <div className="pointer-events-none sticky bottom-0 flex justify-end p-4"><a href={`https://wa.me/${fullNumber(content.whatsapp)}`} target="_blank" rel="noreferrer noopener" data-track="" className="pointer-events-auto rounded-full bg-[#0b6b3a] px-5 py-3 font-semibold text-white shadow-lg">Chat on WhatsApp</a></div>}
    </div>
  );
}
