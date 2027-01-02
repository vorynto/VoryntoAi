import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { contrast, resolve, type ImageLayer, type PosterDocument, type ShapeLayer, type TextLayer } from "./model.ts";
import { drawText, layoutText, unsupported } from "./text.ts";

/** Resolves an asset id to something an SVG can load: a data URI on the server, or a same-origin address in the browser. */
export type ImageSource = (assetId: string) => string | undefined;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function drawShape(l: ShapeLayer, fill: string, id: string) {
  let paint = `fill="${fill}"`, defs = "";
  if (l.outline) paint = `fill="none" stroke="${fill}" stroke-width="${l.outline}"`;
  else if (l.fade) {
    const [x1, y1, x2, y2] = { up: [0, 1, 0, 0], down: [0, 0, 0, 1], left: [1, 0, 0, 0], right: [0, 0, 1, 0] }[l.fade] as [number, number, number, number];
    const stops = [[0, 0], [0.35, 0.3], [0.7, 0.78], [1, 0.95]].map(([o, a]) => `<stop offset="${o}" stop-color="${fill}" stop-opacity="${a}"/>`).join("");
    defs = `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops}</linearGradient>`; paint = `fill="url(#${id})"`;
  }
  const o = l.opacity !== undefined ? ` opacity="${l.opacity}"` : "";
  if (l.shape === "ellipse") return `${defs}<ellipse cx="${l.x + l.w / 2}" cy="${l.y + l.h / 2}" rx="${l.w / 2}" ry="${l.h / 2}" ${paint}${o}/>`;
  if (l.shape === "polygon") return `${defs}<polygon points="${(l.points ?? []).map(([x, y]) => `${l.x + x * l.w},${l.y + y * l.h}`).join(" ")}" ${paint}${o}/>`;
  return `${defs}<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${Math.min(l.radius ?? 0, l.w / 2, l.h / 2)}" ${paint}${o}/>`;
}
function drawImage(l: ImageLayer, href: string | undefined, id: string) {
  if (!href) return "";
  const at = { center: "xMidYMid", top: "xMidYMin", bottom: "xMidYMax", left: "xMinYMid", right: "xMaxYMid" }[l.anchor ?? "center"];
  const o = l.opacity !== undefined ? ` opacity="${l.opacity}"` : "";
  return `<clipPath id="${id}"><rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${Math.min(l.radius ?? 0, l.w / 2, l.h / 2)}"/></clipPath>` +
    `<image clip-path="url(#${id})" x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" preserveAspectRatio="${at} ${l.fit === "cover" ? "slice" : "meet"}" href="${esc(href)}"${o}/>`;
}

/** `idPrefix` keeps gradient and clip ids apart when several posters share one page. */
export function renderSvg(d: PosterDocument, image: ImageSource, o: { idPrefix?: string; /** Wraps each layer in a tagged group, so the editor can move it before the next render arrives. */ tag?: boolean; /** Leaves out the background, so the picture can lie over a video. */ clear?: boolean; only?: (l: PosterDocument["layers"][number]) => boolean } = {}): string {
  const p = o.idPrefix ?? "p";
  const draw = (l: PosterDocument["layers"][number], i: number) => {
    if (l.type === "text") return drawText(l, resolve(l.color, d.palette));
    if (l.type === "shape") return drawShape(l, resolve(l.fill, d.palette), `${p}-${i}`);
    return drawImage(l, image(l.assetId), `${p}-${i}`);
  };
  const body = d.layers.map((l, i) => (l.hidden || (o.only && !o.only(l)) ? "" : o.tag ? `<g data-layer="${l.id}">${draw(l, i)}</g>` : draw(l, i))).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${d.height}" viewBox="0 0 ${d.width} ${d.height}">${o.clear ? "" : `<rect width="${d.width}" height="${d.height}" fill="${resolve(d.background, d.palette)}"/>`}${body}</svg>`;
}

export const FILE_TYPES = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf" } as const;
export type FileType = keyof typeof FILE_TYPES;
/** Final file. Print sizes know their dots per inch, so an A4 document becomes a true A4 page. Colours are RGB. */
export async function exportFile(d: PosterDocument, image: ImageSource, type: FileType): Promise<Uint8Array> {
  const svg = renderSvg(d, image);
  if (type === "svg") return Buffer.from(svg);
  const dpi = d.dpi ?? (d.width === 2480 || d.width === 3508 ? 300 : 0); // A4 and A3 documents don’t carry it
  const img = sharp(Buffer.from(svg), { unlimited: true }).flatten({ background: resolve(d.background, d.palette) }).withMetadata({ density: dpi || 72 });
  if (type === "png") return img.png({ compressionLevel: 9 }).toBuffer();
  if (type === "webp") return img.webp({ quality: 92 }).toBuffer();
  const jpeg = await img.jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer();
  if (type === "jpeg") return jpeg;
  const pdf = await PDFDocument.create(); const k = dpi ? 72 / dpi : 0.75;
  const page = pdf.addPage([d.width * k, d.height * k]);
  page.drawImage(await pdf.embedJpg(jpeg), { x: 0, y: 0, width: d.width * k, height: d.height * k });
  return pdf.save();
}

export type Issue = { layer: string; name: string; kind: "overflow" | "contrast" | "small" | "outside" | "overlap" | "characters"; message: string };
/** Checks what a careful designer would check: does it fit, can it be read, does anything collide. */
export async function checkDocument(d: PosterDocument, image: ImageSource): Promise<Issue[]> {
  const issues: Issue[] = []; const texts = d.layers.filter((l): l is TextLayer => l.type === "text" && !l.hidden && l.text.trim() !== "");
  const scale = Math.min(1, 400 / Math.max(d.width, d.height));
  const { data, info } = await sharp(Buffer.from(renderSvg(d, image, { only: (l) => l.type !== "text" })), { unlimited: true })
    .resize(Math.round(d.width * scale), Math.round(d.height * scale), { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const add = (l: TextLayer, kind: Issue["kind"], message: string) => issues.push({ layer: l.id, name: l.name, kind, message });
  const boxes = texts.map((l) => { const t = layoutText(l); const y = l.valign === "top" ? l.y : l.valign === "bottom" ? l.y + l.h - t.height : l.y + (l.h - t.height) / 2; return { l, t, y }; });
  for (const { l, t, y } of boxes) {
    if (t.overflow) add(l, "overflow", "The text doesn’t fit its box. Shorten it or make the box larger.");
    const odd = unsupported(l.text, l); if (odd.length) add(l, "characters", `These characters can’t be drawn and are left out: ${odd.slice(0, 5).join(" ")}`);
    if (t.size < Math.min(d.width, d.height) * 0.0155) add(l, "small", "This text is too small to read comfortably.");
    if (l.x < 0 || y < -t.size * 0.3 || l.x + l.w > d.width + 1 || y + t.height > d.height + t.size * 0.3) add(l, "outside", "Part of this text is outside the poster.");
    // Contrast against the pixels really behind the text; the 10th percentile ignores stray specks.
    const color = resolve(l.color, d.palette); const c: number[] = [];
    const [x0, x1, y0, y1] = [l.x, l.x + l.w, y, y + t.height].map((v) => Math.round(v * scale)) as [number, number, number, number];
    for (let py = Math.max(0, y0); py < Math.min(info.height, y1); py += 2) for (let px = Math.max(0, x0); px < Math.min(info.width, x1); px += 2) {
      const i = (py * info.width + px) * 3; c.push(contrast(color, `#${[0, 1, 2].map((k) => data[i + k]!.toString(16).padStart(2, "0")).join("")}`));
    }
    c.sort((a, b) => a - b); const worst = c[Math.floor(c.length * 0.1)] ?? 21;
    const large = t.size >= Math.min(d.width, d.height) * 0.036;
    if (worst < (large ? 2.6 : 3.8)) add(l, "contrast", "The text colour is hard to read against what’s behind it.");
  }
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    const w = Math.min(a.l.x + a.l.w, b.l.x + b.l.w) - Math.max(a.l.x, b.l.x), h = Math.min(a.y + a.t.height, b.y + b.t.height) - Math.max(a.y, b.y);
    if (w > 4 && h > Math.min(a.t.size, b.t.size) * 0.45) add(b.l, "overlap", `This overlaps “${a.l.name}”.`);
  }));
  return issues;
}
