import { UUID } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
/** A picture on the public website. The file for an id never changes, so it can be kept for a year. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const none = new Response(null, { status: 404 }); if (!UUID.test(id)) return none;
  const { data, error } = await serviceClient().storage.from("website-files").download(id); if (error || !data) return none;
  return new Response(data.stream(), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
