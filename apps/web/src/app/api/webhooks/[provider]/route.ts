import { after } from "next/server";
import { dispatchEmails } from "@/lib/email/dispatch";
import { activeProvider, handleWebhook } from "@/lib/payments";
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const provider = activeProvider();
  if ((await params).provider !== provider.name) return new Response(null, { status: 404 });
  const body = await req.text(); // the signature covers the exact bytes, so read text before parsing
  if (body.length > 200_000) return new Response(null, { status: 413 });
  const status = await handleWebhook(provider, body, req.headers);
  if (status === 200) after(() => dispatchEmails());
  return new Response(null, { status });
}
