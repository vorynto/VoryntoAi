import Link from "next/link";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/site/bits";
import { MobileMenu } from "@/components/site/mobile-menu";
import { ThemeToggle } from "@/components/theme";
import { ButtonLink, Logo } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { legalPath } from "@/lib/content/addresses";
import { services } from "@/lib/content/services";
import { legal } from "@/lib/content/site";
import { socialLinks } from "@/lib/content/words";
import { servicePath } from "@/lib/nav";
import { getSite, getWords } from "@/lib/site";
import { leavePreview } from "../admin/website/actions";

type L = readonly [string, string];
const builtIn: L[] = [["/features", "Platform"], ["/ai-agents", "AI Agents"], ["/industry-solutions", "Solutions"], ["/pricing", "Pricing"], ["/integrations", "Integrations"]];
const explore: L[] = [["/about", "About"], ["/platform-overview", "Platform overview"], ["/features", "Features"], ["/ai-agents", "AI agents"], ["/integrations", "Integrations"], ["/industry-solutions", "Industry solutions"], ["/pricing", "Pricing"], ["/plan-comparison", "Plan comparison"], ["/add-ons", "Add-ons"], ["/product-demo", "Product demo"], ["/case-studies", "Case studies"], ["/blog", "Blog"]];
const resources: L[] = [["/help-center", "Help center"], ["/frequently-asked-questions", "Frequently asked questions"], ["/contact", "Contact"], ["/book-a-demo", "Book a demo"], ["/enterprise-sales", "Enterprise sales"], ["/system-status", "System status"], ["/login", "Customer login"]];
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  const [content, footer] = await Promise.all([getSite(), getWords("footer")]), pages = (menu: string) => content.pages.filter((p) => p.menu === menu).map((p): L => [`/${p.slug}`, p.title]);
  const nav = [...builtIn, ...pages("header")], social = socialLinks(footer.social!);
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
      {content.preview && <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-tint px-5 py-2 text-sm"><p><strong>Preview.</strong> You see saved drafts. Visitors don’t.</p><form action={leavePreview}><button type="submit" className="font-semibold text-link underline">Leave preview</button></form></div>}
      {branding.announcement && <p className="bg-tint px-5 py-[7px] text-center text-xs tracking-[0.06em] text-muted">{branding.announcement}</p>}
      <header className="sticky top-0 z-40 border-b bg-bg">
        <div className="wrap flex h-[65px] items-center justify-between gap-3 md:h-[76px] md:gap-[18px]">
          <Link href="/" aria-label={`${branding.product_name} home`}><Logo name={branding.product_name} /></Link>
          <nav aria-label="Main" className="hidden gap-2.5 text-sm font-semibold text-muted md:flex lg:gap-5">{nav.map(([h, l]) => <Link key={h} href={h} className="hover:text-link">{l}</Link>)}</nav>
          <div className="flex items-center gap-1.5 md:gap-5">
            <MobileMenu icon={<Icon name="menu" />}>{[...nav, ["/login", "Log in"] as L].map(([h, l]) => <Link key={h} href={h} className="rounded-lg px-2 py-2.5 font-semibold text-muted hover:text-link">{l}</Link>)}</MobileMenu>
            <ThemeToggle /><Link href="/login" className="hidden hover:text-link md:block">Log in</Link><ButtonLink href="/signup" size="sm" className="max-sm:hidden">Get started</ButtonLink></div>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="border-t pt-12 pb-7">
        <div className="wrap">
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            <div className="max-lg:col-span-2"><Logo name={branding.product_name} className="text-[19px]!" /><p className="my-4 max-w-xs whitespace-pre-line text-muted">{footer.line}</p><ButtonLink href="/demo" size="sm" variant="secondary">Explore the demo</ButtonLink>{branding.support_email && <a className="mt-4 block text-sm text-link" href={`mailto:${branding.support_email}`}>{branding.support_email}</a>}{social.length > 0 && <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">{social.map(([name, url]) => <li key={url}><a href={url} rel="noreferrer" className="text-link">{name}</a></li>)}</ul>}</div>
            <FooterList title="Platform" links={services.map((s) => [servicePath(s), s.title])} />
            <FooterList title="Explore" links={explore} />
            <FooterList title="Resources" links={[...resources, ...pages("footer"), ...Object.entries(legal).map(([k, d]): L => [legalPath(k), d.title])]} />
          </div>
          <p className="mt-8 border-t pt-5 text-sm text-muted">© {new Date().getFullYear()} Vorynto Pvt. Ltd.</p>
        </div>
      </footer>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Organization", name: "Vorynto Pvt. Ltd.", url: process.env.NEXT_PUBLIC_SITE_URL, brand: branding.product_name }} />
    </>
  );
}
const FooterList = ({ title, links }: { title: string; links: L[] }) => (
  <div><h2 className="text-[19px]">{title}</h2><ul className="mt-2 text-sm">{links.map(([h, l]) => <li key={h}><Link href={h} className="block py-1 text-muted hover:text-link">{l}</Link></li>)}</ul></div>
);
