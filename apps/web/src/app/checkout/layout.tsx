import Link from "next/link";
import { Logo } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { title: "Checkout", robots: { index: false } };
export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  return <><header className="border-b bg-surface"><div className="wrap flex h-16 items-center"><Link href="/" aria-label="Home"><Logo name={branding.product_name} /></Link></div></header><main className="wrap py-10">{children}</main></>;
}
