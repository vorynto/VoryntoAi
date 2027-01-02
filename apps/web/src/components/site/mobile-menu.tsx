"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
/** Closes by itself when another page opens, because the key changes. */
export const MobileMenu = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <details key={usePathname()} className="md:hidden"><summary aria-label="Menu" className="grid size-10 list-none place-items-center rounded-[9px] border bg-surface">{icon}</summary><nav aria-label="Mobile" className="absolute inset-x-0 top-full grid border-b bg-surface p-5 shadow-xl">{children}</nav></details>
);
