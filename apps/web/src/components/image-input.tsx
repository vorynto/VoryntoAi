"use client";
import type { ChangeEvent, InputHTMLAttributes } from "react";
/** Vercel refuses request bodies over 4.5 MB, so larger pictures are shrunk before they are sent. The server still checks and re-encodes every file. */
const MAX_BYTES = 4_000_000; const MAX_SIDE = 3000; // the server keeps no more than 3000 pixels

async function shrink(file: File) {
  const picture = await createImageBitmap(file); const canvas = document.createElement("canvas");
  try {
    for (let side = MAX_SIDE; side >= 1000; side *= 0.75) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
      canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
      // WebP keeps transparency. Browsers that can't write it give a PNG instead.
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, file.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.9));
      if (blob && blob.size <= MAX_BYTES) return new File([blob], file.name, { type: blob.type });
    }
  } finally { picture.close(); }
  return null;
}
/** The picture itself, or a smaller copy that can be sent. Null when it can't be made small enough. */
export const smallEnough = async (file: File) => (file.size <= MAX_BYTES ? file : shrink(file));
async function prepare(e: ChangeEvent<HTMLInputElement>) {
  const input = e.currentTarget; const file = input.files?.[0]; input.setCustomValidity("");
  if (!file || file.size <= MAX_BYTES) return;
  input.setCustomValidity("Still preparing your picture. Try again in a moment."); // stops the form being sent too early
  const smaller = file.type && !file.type.startsWith("image/") ? null : await shrink(file).catch(() => null);
  if (input.files?.[0] !== file) return; // another file was chosen meanwhile
  if (!smaller) return input.setCustomValidity("That file is too large. Choose one under 4 MB.");
  const files = new DataTransfer(); files.items.add(smaller); input.files = files.files; input.setCustomValidity("");
}
export const ImageInput = ({ pdf, also, ...props }: InputHTMLAttributes<HTMLInputElement> & { pdf?: boolean; also?: string }) => <input {...props} type="file" accept={`image/png,image/jpeg,image/webp${pdf ? ",application/pdf" : ""}${also ? `,${also}` : ""}`} className="file-field" onChange={prepare} />;
