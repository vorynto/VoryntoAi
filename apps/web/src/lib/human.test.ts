import { beforeEach, expect, it, vi } from "vitest";
const used = new Set<string>();
vi.mock("server-only", () => ({})); vi.mock("./env", () => ({ env: () => ({ CRON_SECRET: "a-secret-for-this-test" }) }));
vi.mock("./request", () => ({ withinRate: async (_: string, __: number, ___: number, id: string) => { const first = !used.has(id); used.add(id); return first; } }));
import { isHuman, newChallenge } from "./human";
import { solve } from "./human-puzzle";
beforeEach(() => used.clear());
const form = (v: string) => { const d = new FormData(); d.set("human", v); return d; };
it("accepts work done on our own question, once", async () => {
  const answer = await solve(newChallenge()); expect(await isHuman(form(answer))).toBe(true); expect(await isHuman(form(answer))).toBe(false);
}, 30_000);
it("refuses anything else", async () => {
  const answer = await solve(newChallenge()), [c, n] = answer.split("|") as [string, string];
  const moved = `${Number(c.slice(0, 13)) + 1}${c.slice(13)}`;
  for (const bad of ["", "x", c, `${c}|`, `${c}|${n.split(",").map(() => "1").join(",")}`, `${c}|${n},1`, `${moved}|${n}`, `${c.slice(0, -2)}AA|${n}`]) expect(await isHuman(form(bad)), bad).toBe(false);
  expect(await isHuman(form(answer), Date.now() + 16 * 60_000)).toBe(false); expect(await isHuman(new FormData())).toBe(false);
}, 30_000);
