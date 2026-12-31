"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Refreshes the page every few seconds while something on it is still being made. Stops after ten minutes. */
export function AutoRefresh({ every = 5000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => { let n = 0; const t = setInterval(() => { if (++n > 600_000 / every) return clearInterval(t); if (!document.hidden) router.refresh(); }, every); return () => clearInterval(t); }, [router, every]);
  return null;
}
