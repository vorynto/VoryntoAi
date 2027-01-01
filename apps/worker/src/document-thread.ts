/** Reads one document in its own thread, which is stopped if the file makes it hang or use too much memory. */
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { DocumentError, readDocument, type Found } from "./document.ts";
type Input = { bytes: Uint8Array; mime: string; name: string }; type Output = { found: Found } | { error: string };
export const readApart = (input: Input, limit = 90_000) => new Promise<Found>((ok, no) => {
  const w = new Worker(new URL(import.meta.url), { workerData: input, env: {}, execArgv: ["--disable-warning=ExperimentalWarning"], resourceLimits: { maxOldGenerationSizeMb: 400 } });
  const end = (f: () => void) => { clearTimeout(t); void w.terminate(); f(); }; const t = setTimeout(() => end(() => no(new DocumentError("too_long"))), limit);
  w.once("message", (m: Output) => end(() => ("found" in m ? ok(m.found) : no(new DocumentError(m.error))))); w.once("error", () => end(() => no(new DocumentError("broken")))); w.once("exit", () => end(() => no(new DocumentError("broken"))));
});
if (!isMainThread && parentPort && (workerData as Input | null)?.mime) { const d = workerData as Input; parentPort.postMessage(await readDocument(new Uint8Array(d.bytes), d.mime, d.name).then((found): Output => ({ found }), (e: unknown): Output => ({ error: e instanceof DocumentError ? e.message : "broken" }))); }
