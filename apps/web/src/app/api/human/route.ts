import { newChallenge } from "@/lib/human";
export const dynamic = "force-dynamic";
export const GET = () => Response.json({ challenge: newChallenge() }, { headers: { "cache-control": "no-store" } });
