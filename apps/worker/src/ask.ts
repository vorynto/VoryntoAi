import { ModelError, type Prompt, type Provider, type Shape, type Usage } from "./providers.ts";

export type Run = { provider: string; model: string; status: "succeeded" | "failed" | "rejected"; error: string | null; usage: Usage; ms: number };
export type Models = { providers: Map<string, Provider>; log: (run: Run) => Promise<void> };
export type Guide = { sells: string; audience: string; strengths: string; words_to_use: string; words_to_avoid: string; rules: string };
/** What every writing job is told about the customer. */
export type Business = {
  brand: { name: string; description: string; website: string | null; tone: string; primary: string | null; secondary: string | null; guide?: Guide };
  business: { category: string | null; profile: unknown; /** Written by Vorynto for this kind of business, or for all. */ guidance?: { title: string; text: string }[] }; providers: { key: string; kind: string; model: string }[];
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

/** The brand as a writer needs to know it. Empty answers are left out, so nothing invites a guess. */
export const aboutBrand = ({ brand, business }: Business) => Object.fromEntries(Object.entries({
  name: brand.name, description: brand.description, category: business.category, what_it_sells: brand.guide?.sells, customers: brand.guide?.audience, why_people_choose_it: brand.guide?.strengths,
  tone_of_voice: brand.tone, words_to_use: brand.guide?.words_to_use, words_never_to_use: brand.guide?.words_to_avoid, rules_to_follow: brand.guide?.rules, advice_for_this_kind_of_business: business.guidance?.map((g) => `${g.title}: ${g.text}`),
}).filter(([, v]) => (Array.isArray(v) ? v.length : v)));
/** Asking a model to avoid a word is not enough, so its reply is checked too. */
export function avoided(text: string, { brand }: Business): string | null {
  const flat = (s: string) => ` ${(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(" ")} `; const all = flat(text);
  const hit = (brand.guide?.words_to_avoid ?? "").split(/[,;\n]/).map((w) => w.trim()).find((w) => flat(w).trim() && all.includes(flat(w))); return hit ? `word to avoid: ${hit}` : null;
}
