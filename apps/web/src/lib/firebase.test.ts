import { createServer, type Server } from "node:http";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { assertion, firebase, readAccount, type Account } from "./firebase";
const keys = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
let server: Server, base = "", a: Account, answer: [number, object] = [200, {}], asked: { url: string; auth?: string; body: string }[] = [], passes = 0;
beforeAll(async () => {
  server = createServer((q, s) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => {
    if (q.url === "/token") { passes++; s.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ access_token: `pass-${passes}`, expires_in: 3600 })); return; }
    asked.push({ url: q.url!, auth: q.headers.authorization, body: b }); s.writeHead(answer[0], { "content-type": "application/json" }).end(JSON.stringify(answer[1])); }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  a = readAccount(JSON.stringify({ type: "service_account", project_id: "vorynto-test", client_email: "push@vorynto-test.example", private_key: keys.privateKey, token_uri: `${base}/token` }))!;
});
afterAll(() => { server.close(); }); beforeEach(() => { asked = []; passes = 0; answer = [200, { name: "projects/x/messages/1" }]; });
const alert = { id: 7, address: "fid-of-a-phone", title: "Kaveri Coffee", text: "Divya is now your lead", slug: "kaveri", path: "modules/crm/1", notice: 12 };
it("accepts only a whole key file", () => { expect(a.project_id).toBe("vorynto-test"); for (const bad of ["", "{}", "not json", JSON.stringify({ project_id: "x" })]) expect(readAccount(bad)).toBeNull(); });
it("signs who we are", () => {
  const [h, b, sig] = assertion(a, 1_800_000_000).split("."); expect(createVerify("RSA-SHA256").update(`${h}.${b}`).verify(keys.publicKey, sig!, "base64url")).toBe(true);
  expect(JSON.parse(Buffer.from(b!, "base64url").toString())).toEqual({ iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: a.token_uri, iat: 1_800_000_000, exp: 1_800_003_600 });
});
it("sends to one phone, and asks for a pass once", async () => {
  const send = firebase(a, base); expect(await send(alert)).toEqual({ outcome: "sent", error: null }); await send({ ...alert, notice: null }); expect(passes).toBe(1);
  expect(asked[0]).toMatchObject({ url: "/v1/projects/vorynto-test/messages:send", auth: "Bearer pass-1" }); const m = (JSON.parse(asked[0]!.body) as { message: Record<string, unknown> }).message;
  expect(m).toMatchObject({ fid: "fid-of-a-phone", notification: { title: "Kaveri Coffee", body: "Divya is now your lead" }, data: { slug: "kaveri", path: "modules/crm/1", notice: "12" } }); expect(m).not.toHaveProperty("token");
});
const fcm = (status: string, errorCode?: string) => ({ error: { status, details: errorCode ? [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode }] : [] } });
it.each([
  ["a phone that removed the app", 404, fcm("NOT_FOUND", "UNREGISTERED"), "gone"], ["a phone of another project", 403, fcm("PERMISSION_DENIED", "SENDER_ID_MISMATCH"), "gone"], ["too many at once", 429, fcm("RESOURCE_EXHAUSTED", "QUOTA_EXCEEDED"), "later"],
  ["trouble at Google", 503, {}, "later"], ["something wrong with the message", 400, fcm("INVALID_ARGUMENT", "INVALID_ARGUMENT"), "refused"], ["no permission to send", 403, fcm("PERMISSION_DENIED"), "refused"],
] as const)("%s", async (_, status, body, outcome) => { answer = [status, body]; expect((await firebase(a, base)(alert)).outcome).toBe(outcome); });
it("gets a new pass when the old one is refused, and waits when Google can’t be reached", async () => {
  const send = firebase(a, base); answer = [401, fcm("UNAUTHENTICATED")]; expect((await send(alert)).outcome).toBe("later"); answer = [200, {}]; expect((await send(alert)).outcome).toBe("sent"); expect(passes).toBe(2);
  expect(await firebase({ ...a, token_uri: "http://127.0.0.1:1/" }, base)(alert)).toEqual({ outcome: "later", error: "unreachable" });
});
