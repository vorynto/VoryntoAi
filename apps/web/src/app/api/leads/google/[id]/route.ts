import { takeLead } from "@/lib/intake-route";
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) { return takeLead(req, (await params).id, "google_ads"); }
