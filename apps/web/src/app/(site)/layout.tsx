import Link from "next/link";
import { JsonLd } from "@/components/site/bits";
import { ButtonLink, Logo } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { services } from "@/lib/content/services";
import { socialLinks } from "@/lib/content/words";
import { getSite, getWords } from "@/lib/site";
import { leavePreview } from "../admin/website/actions";

const builtIn = [["/features", "Features"], ["/agents", "AI agents"], ["/industries", "Industries"], ["/pricing", "Pricing"]] as const;
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  const [content, footer] = await Promise.all([getSite(), getWords("footer")]), pages = (menu: string) => content.pages.filter((p) => p.menu === menu).map((p): [string, string] => [`/${p.slug}`, p.title]);
  const nav: (readonly [string, string])[] = [...builtIn, ...(content.posts.length ? [["/blog", "Blog"] as const] : []), ...pages("header")], social = socialLinks(footer.social!);
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
      {content.preview && <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-tint px-5 py-2 text-sm"><p><strong>Preview.</strong> You see saved drafts. Visitors don’t.</p><form action={leavePreview}><button type="submit" className="font-semibold text-link underline">Leave preview</button></form></div>}
      {branding.announcement && <p className="bg-deep px-5 py-2 text-center text-sm text-white">{branding.announcement}</p>}
      <header className="sticky top-0 z-40 border-b bg-bg/95 backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between gap-4">
          <Link href="/" aria-label={`${branding.product_name} home`}><Logo name={branding.product_name} /></Link>
          <nav aria-label="Main" className="hidden gap-7 text-sm font-medium md:flex">{nav.map(([h, l]) => <Link key={h} href={h} className="hover:text-link">{l}</Link>)}</nav>
          <div className="hidden items-center gap-2 md:flex"><ButtonLink href="/login" variant="ghost" size="sm">Log in</ButtonLink><ButtonLink href="/pricing" size="sm">Get started</ButtonLink></div>
          <details className="relative md:hidden">
            <summary className="list-none rounded-lg border bg-surface px-3 py-2 text-sm font-semibold">Menu</summary>
            <nav aria-label="Mobile" className="absolute right-0 mt-2 grid w-56 rounded-xl border bg-surface p-2 shadow-xl">{[...nav, ["/login", "Log in"], ["/pricing", "Get started"]].map(([h, l]) => <Link key={l} href={h!} className="rounded-lg px-3 py-2.5 font-medium hover:bg-tint">{l}</Link>)}</nav>
          </details>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="border-t bg-sunken">
        <div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_2fr_1fr_1fr]">
          <div><Logo name={branding.product_name} /><p className="mt-3 max-w-xs text-sm text-muted">{footer.line}</p>{branding.support_email && <a className="mt-3 block text-sm text-link" href={`mailto:${branding.support_email}`}>{branding.support_email}</a>}{social.length > 0 && <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">{social.map(([name, url]) => <li key={url}><a href={url} rel="noreferrer" className="text-link">{name}</a></li>)}</ul>}</div>
          <FooterList title="Services" columns links={services.map((s) => [`/services/${s.slug}`, s.title])} />
          <FooterList title="Company" links={[["/about", "About"], ["/industries", "Industries"], ["/demo", "Book a demo"], ["/contact", "Contact"], ["/help", "Help centre"], ["/faq", "FAQs"], ["/status", "System status"], ...(content.posts.length ? [["/blog", "Blog"] as [string, string]] : []), ...pages("footer")]} />
          <FooterList title="Legal" links={[["/legal/privacy", "Privacy"], ["/legal/terms", "Terms"], ["/legal/refunds", "Refunds"], ["/legal/cookies", "Cookies"], ["/legal/acceptable-use", "Acceptable use"], ["/legal/security", "Security"]]} />
        </div>
      </footer>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Organization", name: "Vorynto Pvt. Ltd.", url: site, brand: branding.product_name }} />
    </>
  );
}
const FooterList = ({ title, links, columns }: { title: string; links: [string, string][]; columns?: boolean }) => (
  <div><h2 className="text-sm">{title}</h2><ul className={`mt-3 gap-x-6 text-sm ${columns ? "sm:columns-2" : ""}`}>{links.map(([h, l]) => <li key={h} className="mb-2"><Link href={h} className="text-muted hover:text-link">{l}</Link></li>)}</ul></div>
);
