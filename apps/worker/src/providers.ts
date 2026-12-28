/** One interface for every model host. Each provider returns a reply in the asked-for shape and what the call used; it never touches the database. */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export type Prompt = { system: string; user: string };
export type Usage = { inputTokens: number; outputTokens: number };
/** What the reply must look like. `maxTokens` caps small local models; hosted ones get room to think first. */
export type Shape<T> = { name: string; schema: z.ZodType<T>; maxTokens: number };
export type Provider = <T>(model: string, prompt: Prompt, shape: Shape<T>) => Promise<{ data: T; usage: Usage }>;
/** `rejected` means the model answered but the answer can't be used. Usage is kept, because it was still paid for. */
export class ModelError extends Error { kind: "failed" | "rejected"; usage: Usage; constructor(message: string, kind: "failed" | "rejected" = "failed", usage: Usage = { inputTokens: 0, outputTokens: 0 }) { super(message); this.kind = kind; this.usage = usage; } }
const TIMEOUT = 90_000;

export const anthropic = (apiKey: string, baseURL?: string): Provider => {
  const client = new Anthropic({ apiKey, baseURL, timeout: TIMEOUT, maxRetries: 1 });
  return async (model, p, shape) => {
    let r;
    try {
      r = await client.messages.create({ model, max_tokens: 16000, system: p.system, messages: [{ role: "user", content: p.user }], output_config: { format: zodOutputFormat(shape.schema) } });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new ModelError("The API key was refused");
      if (e instanceof Anthropic.RateLimitError) throw new ModelError("Rate limited");
      if (e instanceof Anthropic.APIConnectionError) throw new ModelError("Could not connect or timed out");
      if (e instanceof Anthropic.APIError) throw new ModelError(`API error ${e.status}`);
      throw e;
    }
    const usage = { inputTokens: r.usage.input_tokens + (r.usage.cache_read_input_tokens ?? 0) + (r.usage.cache_creation_input_tokens ?? 0), outputTokens: r.usage.output_tokens };
    // Refusals, cut-off replies and schema failures all move on to the next provider.
    if (r.stop_reason !== "end_turn") throw new ModelError(`Stopped early: ${r.stop_reason}`, "rejected", usage);
    return { data: parse(shape, r.content.map((b) => (b.type === "text" ? b.text : "")).join(""), usage), usage };
  };
};

const completion = z.object({ choices: z.array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string().nullish() }) })).min(1), usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).partial().nullish() });
/** Ollama, vLLM, llama.cpp and OpenAI all speak this protocol. */
export const openaiCompatible = (o: { baseUrl: string; apiKey?: string; limitField?: "max_completion_tokens"; /** Older llama.cpp servers take the schema inside json_object. */ schemaMode?: "json_object" }): Provider => async (model, p, shape) => {
  let res: Response; const schema = z.toJSONSchema(shape.schema);
  try {
    res = await fetch(`${o.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST", signal: AbortSignal.timeout(TIMEOUT), headers: { "content-type": "application/json", ...(o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : {}) },
      body: JSON.stringify({
        model, messages: [{ role: "system", content: p.system }, { role: "user", content: p.user }], [o.limitField ?? "max_tokens"]: o.limitField ? 16000 : shape.maxTokens,
        response_format: o.schemaMode ? { type: "json_object", schema } : { type: "json_schema", json_schema: { name: shape.name, strict: true, schema } },
      }),
    });
  } catch { throw new ModelError("Could not connect or timed out"); }
  if (!res.ok) throw new ModelError(res.status === 401 ? "The API key was refused" : `API error ${res.status}`);
  const r = completion.safeParse(await res.json().catch(() => null));
  if (!r.success) throw new ModelError("Unexpected response");
  const usage = { inputTokens: r.data.usage?.prompt_tokens ?? 0, outputTokens: r.data.usage?.completion_tokens ?? 0 }; const c = r.data.choices[0]!;
  if (c.finish_reason && c.finish_reason !== "stop") throw new ModelError(`Stopped early: ${c.finish_reason}`, "rejected", usage);
  return { data: parse(shape, c.message.content ?? "", usage), usage };
};

function parse<T>(shape: Shape<T>, text: string, usage: Usage): T {
  let json: unknown; try { json = JSON.parse(text); } catch { throw new ModelError("Reply was not valid JSON", "rejected", usage); }
  const r = shape.schema.safeParse(json); if (!r.success) throw new ModelError("Reply had the wrong shape", "rejected", usage);
  return r.data;
}

/** Keys match public.ai_providers. A provider without credentials here is reported as not connected and never called. */
export function providersFromEnv(env: Record<string, string | undefined>): Map<string, Provider> {
  const m = new Map<string, Provider>();
  if (env.LOCAL_AI_URL) m.set("local", openaiCompatible({ baseUrl: env.LOCAL_AI_URL, apiKey: env.LOCAL_AI_KEY, schemaMode: env.LOCAL_AI_SCHEMA_MODE === "json_object" ? "json_object" : undefined }));
  if (env.ANTHROPIC_API_KEY) m.set("anthropic", anthropic(env.ANTHROPIC_API_KEY));
  if (env.OPENAI_API_KEY) m.set("openai", openaiCompatible({ baseUrl: "https://api.openai.com/v1", apiKey: env.OPENAI_API_KEY, limitField: "max_completion_tokens" }));
  return m;
}
