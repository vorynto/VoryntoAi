/* Words for documents that facts are taken from. Reading happens on the worker, and the rules live in the database. */
export const MAX_DOCUMENT = 20 * 1024 * 1024;
export const DOCUMENTS = ".pdf,.docx,.xlsx,.csv,.txt";
const failures: Record<string, string> = {
  no_text: "We found no words in it. Scanned pages are pictures, and we can’t read words in pictures yet. Use the original file, or type the facts yourself.",
  locked: "It has a password, or is an older Word or Excel file. Save a copy without a password as PDF, DOCX or XLSX and add that.",
  broken: "We couldn’t open it. Check that it opens on your computer, then save it again and add the new copy.",
  unreadable: "Its letters are stored in a way we can’t read. Some older Indian fonts do this. Save it again with a Unicode font, or type the facts yourself.",
  too_long: "It’s too large to read. Split it into smaller files.",
};
export const failureText = (code: string) => (Object.hasOwn(failures, code) ? failures[code]! : "Something went wrong while reading it. Try again.");
/** Another try can only help when the file itself wasn't the problem. */
export const worthRetrying = (code: string) => !Object.hasOwn(failures, code);
const notes: Record<string, string> = { long: "It’s long, so only the first 200 parts are here.", pages: "Only the first 100 pages were read.", hidden: "Hidden rows, columns or sheets were left out." };
export const noteText = (codes: string[]) => codes.map((c) => notes[c]).filter(Boolean).join(" ");
export const DOCUMENT_STATUS = { reading: "Reading", ready: "Ready to check", failed: "Couldn’t read it" } as const;
