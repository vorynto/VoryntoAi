import "server-only";
import { dispatchEmails } from "@/lib/email/dispatch";
import { dispatchPushes } from "@/lib/push";
/** Tells people now instead of at the next scheduled run. Call it after anything that may have left a notice. One kind failing doesn't stop the other. */
export async function sendNotices() { await Promise.all([dispatchEmails(), dispatchPushes()].map((p) => p.catch((e: Error) => console.error("Notices not sent", e.message)))); }
