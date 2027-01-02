import type { Instrumentation } from "next";
export const onRequestError: Instrumentation.onRequestError = async (err, _, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err as Error & { digest?: string }; const { recordError } = await import("./lib/site-errors");
  await recordError("server", context.routePath, e?.message ?? String(err), e?.digest); // the route, never the address: addresses can hold private links
};
