/* The small sum a visitor's browser does before a public form is sent. Seconds for one person, expensive for someone sending thousands.
   Many small puzzles instead of one large one, so the time is about the same for everyone. */
export const PUZZLES = 16, ZERO_BITS = 10;
const enc = new TextEncoder();
const fits = async (text: string) => { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))); return h[0] === 0 && h[1]! >> (16 - ZERO_BITS) === 0; };
export async function solve(challenge: string, stop: () => boolean = () => false): Promise<string> {
  const found: number[] = [];
  for (let i = 0; i < PUZZLES; i++) for (let n = 0; ; n++) { if (stop()) return ""; if (await fits(`${challenge}.${i}.${n}`)) { found.push(n); break; } }
  return `${challenge}|${found.join(",")}`;
}
export async function solved(challenge: string, answers: string): Promise<boolean> {
  const list = answers.split(","); if (list.length !== PUZZLES || !list.every((n) => /^\d{1,7}$/.test(n))) return false;
  return (await Promise.all(list.map((n, i) => fits(`${challenge}.${i}.${Number(n)}`)))).every(Boolean);
}
