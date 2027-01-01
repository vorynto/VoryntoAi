/* What the media library takes. The database holds the same limits, and the server checks each stored file against this. */
export type Kind = "photo" | "logo" | "video" | "audio" | "document";
export const KINDS: Record<Kind, string> = { photo: "Photos", logo: "Logos", video: "Videos", audio: "Sounds", document: "Documents" };
export const isKind = (v: unknown): v is Kind => typeof v === "string" && Object.hasOwn(KINDS, v);
export const RIGHTS = { own: "We made it, or own it", permission: "The owner gave permission", licensed: "We have a licence" } as const;
export const isRights = (v: unknown): v is keyof typeof RIGHTS => typeof v === "string" && Object.hasOwn(RIGHTS, v);
export const MAX_FILE = 50 * 1024 * 1024;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const types: Record<string, { kind: Kind; mime: string }> = {
  png: { kind: "photo", mime: "image/png" }, jpg: { kind: "photo", mime: "image/jpeg" }, jpeg: { kind: "photo", mime: "image/jpeg" }, webp: { kind: "photo", mime: "image/webp" },
  mp4: { kind: "video", mime: "video/mp4" }, webm: { kind: "video", mime: "video/webm" }, mov: { kind: "video", mime: "video/quicktime" },
  mp3: { kind: "audio", mime: "audio/mpeg" }, m4a: { kind: "audio", mime: "audio/mp4" }, wav: { kind: "audio", mime: "audio/wav" }, pdf: { kind: "document", mime: "application/pdf" },
  docx: { kind: "document", mime: DOCX }, xlsx: { kind: "document", mime: XLSX }, csv: { kind: "document", mime: "text/csv" }, txt: { kind: "document", mime: "text/plain" },
};
export const ACCEPT = Object.keys(types).map((e) => `.${e}`).join(",");
/** From the ending of the name. Browsers disagree about what to call sound files. */
export const typeOf = (name: string) => { const e = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ""; return Object.hasOwn(types, e) ? types[e]! : null; };
/** Whether the first bytes of a file fit what it says it is. */
export function looksLike(mime: string, b: Uint8Array): boolean {
  const at = (i: number, s: string) => [...s].every((c, n) => b[i + n] === c.charCodeAt(0));
  switch (mime) {
    case "application/pdf": return at(0, "%PDF-");
    case DOCX: case XLSX: return at(0, "PK\u0003\u0004");
    case "text/csv": case "text/plain": return b.length > 0 && ((b[0] === 0xff && b[1] === 0xfe) || !b.includes(0));
    case "video/webm": return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case "video/mp4": case "audio/mp4": return at(4, "ftyp");
    case "video/quicktime": return ["ftyp", "moov", "mdat", "wide", "free"].some((t) => at(4, t));
    case "audio/wav": return at(0, "RIFF") && at(8, "WAVE");
    case "audio/mpeg": return at(0, "ID3") || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0);
    default: return false;
  }
}
const endings: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "application/pdf": "pdf", [DOCX]: "docx", [XLSX]: "xlsx", "text/csv": "csv", "text/plain": "txt" };
/** A name for the downloaded file that every computer accepts, with the right ending. */
export const downloadName = (name: string, mime: string) => `${name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[\u0000-\u001f\u007f"*/:<>?\\|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "file"}.${endings[mime] ?? "bin"}`;
export const size = (bytes: number) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
/** Null when nothing needs saying about the right to use a file. */
export function rightsNote(rights: string, until: string | null, today: string): { text: string; late: boolean } | null {
  if (until && until < today) return { text: "Right to use has ended", late: true };
  if (until && Date.parse(until) - Date.parse(today) <= 30 * 86_400_000) return { text: "Right to use ends soon", late: false };
  return rights === "unknown" ? { text: "Rights not noted", late: false } : null;
}
