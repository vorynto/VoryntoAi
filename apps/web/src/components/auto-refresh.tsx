"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Refreshes the page every few seconds while something on it is still being made. Stops after ten minutes. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => { let n = 0; const t = setInterval(() => { if (++n > 120) return clearInterval(t); if (!document.hidden) router.refresh(); }, 5000); return () => clearInterval(t); }, [router]);
  return null;
}
