import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { briefSchema, conceptsSchema, useFonts } from "@vorynto/poster";
import type { Run } from "../src/ask.ts";
import { captionPrompt, writePost, type PostJob } from "../src/post.ts";
import { buildPrompt, makePoster, type PosterJob } from "../src/poster.ts";
import { anthropic, openaiCompatible, providersFromEnv, type Provider } from "../src/providers.ts";
import { runSchedule } from "../src/schedule.ts";

beforeAll(() => useFonts(fileURLToPath(new URL("../../../packages/poster/fonts", import.meta.url))));
let server: Server | undefined; afterEach(() => { server?.close(); server = undefined; });
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- request bodies are inspected loosely
type Seen = { url: string; headers: IncomingMessage["headers"]; body: any };
/** A real HTTP server that answers in the provider's documented format, so the request and parsing code runs for real. */
async function host(status: number, reply: unknown) {
  const seen: Seen[] = [];
  server = createServer((q, s) => { let b = ""; q.on("data", (c) => (b += c)).on("end", () => { seen.push({ url: q.url!, headers: q.headers, body: JSON.parse(b) }); s.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(reply)); }); });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}
const concept = { eyebrow: "Festive season", headline: "Silk worth waiting for", subhead: "Handwoven sarees for the season.", points: [], cta: "Visit the store", style: "elegant" as const };
const concepts = [concept, { ...concept, headline: "Woven by hand" }, { ...concept, headline: "Wear the season" }];
const named = (c: object[]) => ({ first: c[0], second: c[1] ?? c[0], third: c[2] ?? c[0] });
const reply = JSON.stringify(named(concepts)); const shape = { name: "poster_concepts", schema: conceptsSchema, maxTokens: 1500 };
const claude = (o: object = {}) => ({ id: "msg_1", type: "message", role: "assistant", model: "m", content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: reply }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 400, output_tokens: 200 }, ...o });
const chat = (content: string, finish = "stop") => ({ choices: [{ index: 0, finish_reason: finish, message: { role: "assistant", content } }], usage: { prompt_tokens: 300, completion_tokens: 150 } });
const prompt = { system: "s", user: "u" };

const job = (o: Partial<PosterJob> = {}, brief: object = {}): PosterJob => ({
  id: "j", token: "t", tenant_id: "x", attempt: 1, input: { brief: briefSchema.parse({ message: "Our biggest festive sale of handwoven sarees", objective: "offer", style: "bold", language: "en", offer: "40% off", phone: "+91 98400 12345", ...brief }), format: "instagram_square" },
  brand: { name: "Lakshmi Silks", description: "", website: null, tone: "Warm", primary: "#7a1f3d", secondary: "#e0a030" }, business: { category: "Retail", profile: {} }, logo: null, photo: null, providers: [{ key: "local", kind: "openai_compatible", model: "m" }, { key: "anthropic", kind: "anthropic", model: "m" }], ...o,
});
const run = async (providers: Record<string, Provider>, j = job()) => { const runs: Run[] = []; const options = await makePoster(j, { providers: new Map(Object.entries(providers)), load: async () => "", log: async (r) => { runs.push(r); } }); return { options, runs }; };
const says = (data: unknown): Provider => async () => ({ data: data as never, usage: { inputTokens: 10, outputTokens: 5 } });
const fake = (list: object[]) => says(named(list));
const headlines = (o: Awaited<ReturnType<typeof run>>["options"]) => o.map((x) => x.document.layers.find((l) => l.type === "text" && l.role === "headline")).map((l) => (l as { text: string }).text);

describe("schedule", () => {
  it("calls the site's recurring job with the shared secret, and reports failures", async () => {
    const calls: string[] = []; let status = 200;
    server = createServer((q, s) => { calls.push(`${q.method} ${q.url} ${q.headers.authorization}`); s.writeHead(status).end("{}"); });
    await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expect(await runSchedule(url, "s3cret")).toBeNull(); expect(calls).toEqual(["POST /api/cron/lifecycle Bearer s3cret"]);
    status = 401; expect(await runSchedule(url, "wrong")).toBe("HTTP 401");
    expect(await runSchedule("http://127.0.0.1:1", "s3cret")).toBeTruthy();
  });
});

describe("providers", () => {
  it("Claude: asks for structured output and reads the reply", async () => {
    const h = await host(200, claude()); const r = await anthropic("test-key", h.url)("some-model", prompt, shape);
    expect(r).toEqual({ data: named(concepts), usage: { inputTokens: 400, outputTokens: 200 } });
    expect(h.seen[0]).toMatchObject({ url: "/v1/messages", headers: { authorization: "Bearer test-key" }, body: { model: "some-model", output_config: { format: { type: "json_schema" } } } });
  });
  it("Claude: a refusal is not used, and what it cost is kept", async () => {
    const h = await host(200, claude({ content: [], stop_reason: "refusal" }));
    await expect(anthropic("k", h.url)("m", prompt, shape)).rejects.toMatchObject({ kind: "rejected", usage: { inputTokens: 400 } });
  });
  it("Claude: errors never carry the key", async () => {
    const h = await host(401, { type: "error", error: { type: "authentication_error", message: "bad key test-key" } });
    await expect(anthropic("test-key", h.url)("m", prompt, shape)).rejects.toMatchObject({ kind: "failed", message: "The API key was refused" });
  });
  it("OpenAI-compatible: sends the schema and reads the reply", async () => {
    const h = await host(200, chat(reply)); const r = await openaiCompatible({ baseUrl: `${h.url}/v1/` })("m", prompt, shape);
    expect(r).toEqual({ data: named(concepts), usage: { inputTokens: 300, outputTokens: 150 } });
    expect(h.seen[0]).toMatchObject({ url: "/v1/chat/completions", body: { response_format: { json_schema: { strict: true } } } }); expect(h.seen[0]!.headers.authorization).toBeUndefined();
  });
  it("OpenAI-compatible: cut-off, broken and failed replies are all refused", async () => {
    for (const [status, body, kind] of [[200, chat("{", "length"), "rejected"], [200, chat("not json"), "rejected"], [200, chat('{"first":{}}'), "rejected"], [500, {}, "failed"]] as const) {
      const h = await host(status, body); await expect(openaiCompatible({ baseUrl: h.url })("m", prompt, shape)).rejects.toMatchObject({ kind }); server!.close();
    }
  });
  it("OpenAI-compatible: supports servers that only know the older schema format", async () => {
    const h = await host(200, chat(reply)); await openaiCompatible({ baseUrl: h.url, schemaMode: "json_object" })("m", prompt, shape);
    expect(h.seen[0]!.body.response_format).toMatchObject({ type: "json_object", schema: { type: "object" } });
  });
  it("only providers with credentials exist", () => {
    expect([...providersFromEnv({}).keys()]).toEqual([]);
    expect([...providersFromEnv({ LOCAL_AI_URL: "http://localhost:1", ANTHROPIC_API_KEY: "k" }).keys()]).toEqual(["local", "anthropic"]);
  });
});

describe("making a poster", () => {
  it("gives three different layouts from the customer's words when no model is allowed", async () => {
    const { options, runs } = await run({}, job({ providers: [] }));
    expect(new Set(options.map((o) => o.document.template)).size).toBe(3); expect(options.every((o) => o.made_with === "rules")).toBe(true); expect(runs).toEqual([]);
  });
  it("uses each AI concept, and still prints facts from the brief", async () => {
    const { options, runs } = await run({ local: fake(concepts) });
    expect(new Set(headlines(options)).size).toBe(3); expect(options[0]!.made_with).toBe("local"); expect(runs).toMatchObject([{ status: "succeeded" }]);
    for (const o of options) expect(JSON.stringify(o.document)).toContain("40% off");
  });
  it("drops concepts that invent facts, and falls through to the next provider when none are left", async () => {
    const bad = { ...concept, headline: "Flat 70% off today" };
    expect(headlines((await run({ local: fake([bad, concept]) })).options)).toEqual(Array(3).fill(concept.headline));
    const { options, runs } = await run({ local: fake([bad]), anthropic: fake(concepts) });
    expect(runs.map((r) => r.status)).toEqual(["rejected", "succeeded"]); expect(options[0]!.made_with).toBe("anthropic");
  });
  it("still delivers a poster when every provider is down", async () => {
    const down = openaiCompatible({ baseUrl: "http://127.0.0.1:9" }); const { options, runs } = await run({ local: down });
    expect(options).toHaveLength(3); expect(options[0]!.made_with).toBe("rules"); expect(runs[0]).toMatchObject({ status: "failed" });
  });
  it("does not send phone numbers or addresses it doesn't need to a model", () => {
    const j = job({}, { website: "lakshmisilks.in" }); const p = buildPrompt(briefSchema.parse(j.input.brief), j);
    expect(p.user).not.toContain("98400"); expect(p.user).not.toContain("lakshmisilks.in"); expect(p.system).not.toContain("Lakshmi");
  });
});

describe("writing a post", () => {
  const rules = [["instagram", "Instagram", 2200], ["x", "X", 4000], ["whatsapp", "WhatsApp status", 700]].map(([key, name, max]) => ({ key, name, max })) as PostJob["channels"];
  const post = (o: Partial<PostJob> = {}, brief: object = {}): PostJob => ({ ...job(), channels: rules, input: { brief: { message: "Our biggest festive sale of handwoven sarees", objective: "offer", language: "en", offer: "40% off", when: "Till 12 November", phone: "+91 98400 12345", hashtags: "#LakshmiSilks", ...brief } }, ...o });
  const write = async (providers: Record<string, Provider>, j = post()) => { const runs: Run[] = []; return { ...(await writePost(j, { providers: new Map(Object.entries(providers)), log: async (r) => { runs.push(r); } })), runs }; };
  const good = { instagram: { caption: "Handwoven sarees, made slowly.\n\nCome and feel the weave.", hashtags: "#Sarees handloom, #Under999 #a" }, x: { caption: "Handwoven sarees for the season.", hashtags: "#Sarees" }, whatsapp: { caption: "The festive sale is on.", hashtags: "#Sarees" } };

  it("puts the exact details under the caption, and hashtags only where they belong", async () => {
    const r = await write({ local: says(good) });
    expect(r.captions).toEqual({
      instagram: "Handwoven sarees, made slowly.\n\nCome and feel the weave.\n\n40% off\nTill 12 November\n+91 98400 12345\n\n#LakshmiSilks #Sarees #handloom",
      x: "Handwoven sarees for the season.\n\n40% off\nTill 12 November\n+91 98400 12345\n\n#LakshmiSilks #Sarees",
      whatsapp: "The festive sale is on.\n\n40% off\nTill 12 November\n+91 98400 12345",
    });
    expect(r).toMatchObject({ made_with: "local", runs: [{ status: "succeeded" }] });
  });
  it("replaces only the captions that invent facts, in any script, and moves on when all of them do", async () => {
    const bad = { caption: "फ्लैट ७०% छूट", hashtags: "" }; const r = await write({ local: says({ ...good, x: bad }) });
    expect(r.captions.x).toContain("Our biggest festive sale of handwoven sarees"); expect(r.captions.instagram).toContain("made slowly"); expect(r.runs[0]!.error).toMatch(/x: number not in the brief: 70/);
    const next = await write({ local: says({ instagram: bad, x: bad, whatsapp: bad }), anthropic: says(good) }); expect(next.runs.map((x) => x.status)).toEqual(["rejected", "succeeded"]); expect(next.made_with).toBe("anthropic");
  });
  it("drops a line that only repeats the offer, which is already printed exactly", async () => {
    const r = await write({ local: says({ ...good, whatsapp: { caption: "The festive sale is on.\n\nSale: 40%", hashtags: "" } }) }); expect(r.captions.whatsapp).toBe(good.whatsapp.caption + "\n\n40% off\nTill 12 November\n+91 98400 12345");
  });
  it("shortens a long caption for X at the end of a sentence", async () => {
    const r = await write({ local: says({ ...good, x: { caption: "Handwoven sarees for every day of the season. ".repeat(12), hashtags: "" } }) });
    expect(r.captions.x!.length).toBeLessThanOrEqual(280); expect(r.captions.x).toMatch(/season\.\n\n40% off/);
  });
  it("uses the customer's words when no model is allowed", async () => {
    const r = await write({}, post({ providers: [] })); expect(r.made_with).toBe("rules"); expect(Object.keys(r.captions)).toEqual(["instagram", "x", "whatsapp"]); expect(r.captions.whatsapp).toBe("Our biggest festive sale of handwoven sarees\n\n40% off\nTill 12 November\n+91 98400 12345");
  });
  it("asks for exactly the chosen channels and keeps contact details back", async () => {
    let seen: unknown; const spy: Provider = async (_m, _p, s) => { seen = (await import("zod")).z.toJSONSchema(s.schema); return { data: good as never, usage: { inputTokens: 1, outputTokens: 1 } }; };
    await write({ local: spy }); expect(seen).toMatchObject({ required: ["instagram", "x", "whatsapp"] });
    const p = captionPrompt(post()); expect(p.user).not.toContain("98400"); expect(p.system).not.toContain("LinkedIn"); expect(p.system).not.toContain("Lakshmi");
  });
});
