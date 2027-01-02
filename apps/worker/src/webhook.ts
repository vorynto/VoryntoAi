import { createHmac } from "node:crypto";
import { NetError, type poster } from "./net.ts";

export type Delivery = { id: string; url: string; secret: string; body: object };
export type Delivered = { code: number | null; error: string | null; retry: boolean };
/** The receiver works this out again from the header and the body, to know the message is from us and recent. */
export const sign = (secret: string, time: number, body: string) => `t=${time},v1=${createHmac("sha256", secret).update(`${time}.${body}`).digest("hex")}`;
/** Passes one lead on. Anything but a 2xx answer is a failure. Worth another try: no answer, too busy, or their own fault. */
export async function deliver(d: Delivery, post: ReturnType<typeof poster>, now = Date.now()): Promise<Delivered> {
  const body = JSON.stringify(d.body);
  try {
    const code = await post(d.url, body, { "x-vorynto-delivery": d.id, "x-vorynto-signature": sign(d.secret, Math.floor(now / 1000), body) });
    return code >= 200 && code < 300 ? { code, error: null, retry: false } : { code, error: "refused", retry: code >= 500 || [404, 408, 425, 429].includes(code) };
  } catch (e) { const kind = e instanceof NetError ? e.kind : "unreachable"; return { code: null, error: kind, retry: kind !== "private" }; }
}
