import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { Logo } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { title: "Checkout", robots: { index: false } };
export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  return <><header className="border-b"><div className="wrap flex h-[65px] items-center justify-between md:h-[76px]"><Link href="/" aria-label="Home"><Logo name={branding.product_name} /></Link><ThemeToggle /></div></header><main className="wrap py-10">{children}</main></>;
}
