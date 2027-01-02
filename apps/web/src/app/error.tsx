"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Errors with a code happened on the server, which has already kept them.
  useEffect(() => { if (!error.digest) void fetch("/api/site-error", { method: "POST", keepalive: true, body: JSON.stringify({ path: location.pathname, message: `${error.name}: ${error.message}`.slice(0, 1000) }) }).catch(() => {}); }, [error]);
  return <main className="grid min-h-[70dvh] place-items-center p-6 text-center"><div><h1 className="text-3xl">Something went wrong</h1><p className="mt-2 text-muted">Your data is safe. Try again, and if it keeps happening, contact support{error.digest ? ` with code ${error.digest}` : ""}.</p><Button className="mt-6" onClick={reset}>Try again</Button></div></main>;
}
