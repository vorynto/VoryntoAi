/** Supabase takes a large file in pieces of exactly this size. A dropped connection then costs one piece, not the whole file. While a release is going out, Vercel briefly refuses large requests, and the retries below cover that too. */
const PIECE = 6 * 1024 * 1024;
const ask = (method: string, url: string, headers: Record<string, string>, body: Blob | null, sent?: (bytes: number) => void) => new Promise<XMLHttpRequest | null>((done) => {
  const x = new XMLHttpRequest(); x.open(method, url); for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
  if (sent) x.upload.onprogress = (e) => sent(e.loaded); // fetch can't report how much has been sent
  x.onload = () => done(x); x.onerror = x.onabort = () => done(null); x.send(body);
});
/** Sends a file to private storage through our own domain, a piece at a time. A dropped connection carries on from the last piece that arrived. */
export async function sendFile(file: File, to: { token: string; bucket: string; path: string; mime: string }, progress: (part: number) => void): Promise<boolean> {
  const common = { "tus-resumable": "1.0.0", "x-signature": to.token }; const meta = Object.entries({ bucketName: to.bucket, objectName: to.path, contentType: to.mime }).map(([k, v]) => `${k} ${btoa(v)}`).join(",");
  const made = await ask("POST", "/files/upload", { ...common, "upload-length": String(file.size), "upload-metadata": meta }, null); const id = made?.status === 201 ? made.getResponseHeader("location")?.split("/").pop() : null; if (!id) return false;
  let at = 0;
  for (let failures = 0; at < file.size; ) {
    const from = at; const r = await ask("PATCH", `/files/upload/${id}`, { ...common, "upload-offset": String(at), "content-type": "application/offset+octet-stream" }, file.slice(at, at + PIECE), (n) => progress((from + n) / file.size));
    const next = Number(r?.getResponseHeader("upload-offset")); if (r?.status === 204 && next > at) { at = next; failures = 0; continue; }
    if (++failures > 4) return false; await new Promise((go) => setTimeout(go, 1000 * failures));
    const kept = await ask("HEAD", `/files/upload/${id}`, common, null); if (kept?.status === 200) at = Number(kept.getResponseHeader("upload-offset"));
  }
  return true;
}
