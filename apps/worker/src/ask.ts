import { ModelError, type Prompt, type Provider, type Shape, type Usage } from "./providers.ts";

export type Run = { provider: string; model: string; status: "succeeded" | "failed" | "rejected"; error: string | null; usage: Usage; ms: number };
export type Models = { providers: Map<string, Provider>; log: (run: Run) => Promise<void> };
/** What every writing job is told about the customer. */
export type Business = {
  brand: { name: string; description: string; website: string | null; tone: string; primary: string | null; secondary: string | null };
  business: { category: string | null; profile: unknown }; providers: { key: string; kind: string; model: string }[];
};

/**
 * Tries each allowed provider in order until one gives something usable. `check` keeps the good parts and names what was wrong with the rest.
 * Every call is logged, because every call is paid for. Returns null when none helped.
 */
export async function ask<T, R>(allowed: Business["providers"], t: Models, prompt: Prompt, shape: Shape<T>, check: (reply: T) => { result: R | null; problems: string[] }): Promise<{ provider: string; result: R } | null> {
  for (const p of allowed) {
    const call = t.providers.get(p.key); if (!call) continue;
    const started = Date.now(); const base = { provider: p.key, model: p.model };
    try {
      const r = await call(p.model, prompt, shape); const { result, problems } = check(r.data);
      await t.log({ ...base, status: result ? "succeeded" : "rejected", error: problems.join("; ").slice(0, 500) || null, usage: r.usage, ms: Date.now() - started });
      if (result) return { provider: p.key, result };
    } catch (e) {
      if (!(e instanceof ModelError)) throw e;
      await t.log({ ...base, status: e.kind, error: e.message, usage: e.usage, ms: Date.now() - started });
    }
  }
  return null;
}
