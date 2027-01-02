import { createHmac } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { poster } from "../src/net.ts";
import { deliver } from "../src/webhook.ts";
async function serve(status: number, run: (url: string, got: { body: string; headers: IncomingHttpHeaders; hits: number }) => Promise<void>, headers: Record<string, string> = {}) {
  const got = { body: "", headers: {} as IncomingHttpHeaders, hits: 0 }; const s = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.hits++; got.body = b; got.headers = q.headers; if (status) r.writeHead(status, headers).end("ok"); }); });
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok)); try { await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}/in`, got); } finally { s.closeAllConnections(); s.close(); }
}
const post = poster({ agent: "Test", local: true, timeout: 500 }); const d = (url: string) => ({ id: "d1", url, secret: "key", body: { event: "lead", lead: { name: "Priya ☕" } } });
it("sends the lead with a signature the receiver can check", () => serve(204, async (url, got) => {
  expect(await deliver(d(url), post, 1_700_000_000_000)).toEqual({ code: 204, error: null, retry: false }); expect(JSON.parse(got.body)).toEqual(d(url).body); expect(got.headers["x-vorynto-delivery"]).toBe("d1"); expect(got.headers["x-vorynto-signature"]).toBe(`t=1700000000,v1=${createHmac("sha256", "key").update(`1700000000.${got.body}`).digest("hex")}`);
}));
it("tries again only when that could help, and never follows a redirect", async () => {
  await serve(503, async (url) => expect(await deliver(d(url), post)).toEqual({ code: 503, error: "refused", retry: true })); await serve(401, async (url) => expect(await deliver(d(url), post)).toEqual({ code: 401, error: "refused", retry: false }));
  await serve(302, async (url, got) => { expect(await deliver(d(url), post)).toMatchObject({ code: 302, error: "refused", retry: false }); expect(got.hits).toBe(1); }, { location: "/in" }); await serve(0, async (url) => expect(await deliver(d(url), post)).toEqual({ code: null, error: "unreachable", retry: true }));
});
it("refuses addresses inside our own network", async () => {
  const strict = poster({ agent: "Test", timeout: 2000 }); for (const url of ["http://127.0.0.1/", "https://169.254.169.254/latest", "https://localhost/", "https://[::1]/", "https://8.8.8.8:8443/"]) expect(await deliver(d(url), strict), url).toEqual({ code: null, error: "private", retry: false });
});
