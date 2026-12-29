"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Looks for new notifications once a minute while the tab is open and visible, and refreshes the page only when the number changed. */
export function WatchNotices({ slug, unread }: { slug: string; unread: number }) {
  const router = useRouter();
  useEffect(() => {
    const look = async () => {
      if (document.hidden) return;
      try { const r = await fetch(`/api/notifications?workspace=${encodeURIComponent(slug)}`); const n = r.ok ? ((await r.json()) as { unread: number | null }).unread : null; if (n !== null && n !== unread) router.refresh(); } catch { /* offline: try again next time */ }
    };
    const t = setInterval(look, 60_000); document.addEventListener("visibilitychange", look); return () => { clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, [slug, unread, router]);
  return null;
}
