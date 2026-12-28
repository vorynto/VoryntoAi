import Link from "next/link";
import { Logo } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { robots: { index: false } };
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  return <div className="flex min-h-dvh flex-col items-center px-5 py-10 sm:py-16"><Link href="/" aria-label="Home"><Logo name={branding.product_name} /></Link><main className="mt-10 w-full max-w-md rounded-2xl border bg-surface p-6 sm:p-8">{children}</main></div>;
}
