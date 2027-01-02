import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const vars = { HOSTING_TOKEN: "", HOSTING_PROJECT: "p1", HOSTING_TEAM: "t1" } as Record<string, string>;
vi.mock("./env", () => ({ env: () => vars }));
let a: typeof import("./page-address"); beforeAll(async () => { a = await import("./page-address"); });
const fail = (code: string) => async () => { throw Object.assign(new Error(code), { code }); };
describe("a company’s own page address", () => {
  it("is proven only by the exact record", async () => {
    const seen: string[] = []; const ask = (rows: string[][]) => async (n: string) => { seen.push(n); return rows; };
    expect(await a.hasProof("offers.shop.com", "abc", ask([["v=spf1"], ["vorynto-verify=", "abc"]]))).toBe(true); expect(seen).toEqual(["_vorynto.offers.shop.com"]);
    expect(await a.hasProof("offers.shop.com", "abc", ask([["vorynto-verify=abcd"]]))).toBe(false); expect(await a.hasProof("offers.shop.com", "abc", fail("ENOTFOUND"))).toBe(false); expect(await a.hasProof("offers.shop.com", "abc", fail("ETIMEOUT"))).toBeNull();
  });
  it("is left to staff unless our hosting says it is ready", async () => {
    const calls: [string, RequestInit][] = []; const send = (status: number, body: unknown) => (async (u: string, i: RequestInit) => { calls.push([u, i]); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
    expect(await a.host("offers.shop.com", send(200, { verified: true }))).toBe(false); expect(calls).toHaveLength(0); vars.HOSTING_TOKEN = "secret";
    expect(await a.host("offers.shop.com", send(200, { verified: true }))).toBe(true); expect(calls[0]![0]).toBe("https://api.vercel.com/v10/projects/p1/domains?teamId=t1"); expect(calls[0]![1].body).toBe('{"name":"offers.shop.com"}');
    expect(await a.host("offers.shop.com", send(200, { verified: false }))).toBe(false); expect(await a.host("offers.shop.com", send(409, {}))).toBe(false); expect(await a.unhost("offers.shop.com", send(404, {}))).toBe(true);
  });
  it("accepts what people paste", () => { expect(a.toHost("https://Offers.Shop.com/sale?x=1")).toBe("offers.shop.com"); expect(a.toHost("offers.shop.com.")).toBe("offers.shop.com"); expect(a.toHost("பொம்மை.shop.in")).toMatch(/^xn--/); expect(a.toHost("not a name")).toBe(""); });
});
