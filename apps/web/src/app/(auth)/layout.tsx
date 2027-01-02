import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { Logo } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { robots: { index: false } };
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  return <div className="flex min-h-dvh flex-col items-center px-5 pb-16"><header className="flex h-[65px] w-full max-w-7xl items-center justify-between md:h-[76px] md:px-6"><Link href="/" aria-label="Home"><Logo name={branding.product_name} /></Link><ThemeToggle /></header><main className="card mt-9 w-full max-w-[480px] p-[22px]! md:mt-14 md:p-8!">{children}</main></div>;
}
