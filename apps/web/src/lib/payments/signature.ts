import { createHmac, timingSafeEqual } from "node:crypto";

export const hmac = (secret: string, body: string) => createHmac("sha256", secret).update(body).digest("hex");
export function verifyHmac(secret: string, body: string, signature: string | null | undefined): boolean {
  if (!secret || !signature) return false;
  const a = Buffer.from(hmac(secret, body));
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
