// A studio's logo: shrunk in the browser before it is uploaded, so any photo from a phone will do.
export const LOGO_MAX_PX = 256;
export const LOGO_MAX_FILE_BYTES = 20 * 1024 * 1024; // what we agree to open, not what is stored
export type LogoExt = "webp" | "png";

export const logoObjectPath = (studioId: string, ext: LogoExt, key: string) => `${studioId}/logo-${key}.${ext}`;

/** The largest size that fits in a max × max square with the same proportions. Never bigger than the original. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const k = Math.min(1, max / w, max / h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Browser only. WebP, or PNG where the browser can't write WebP (Safari returns a PNG instead). */
export async function shrinkLogo(file: File): Promise<{ blob: Blob; ext: LogoExt }> {
  const image = await createImageBitmap(file);
  const { w, h } = fitWithin(image.width, image.height, LOGO_MAX_PX);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, w, h);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.9));
  if (!blob) throw new Error("logo not encoded");
  return { blob, ext: blob.type === "image/webp" ? "webp" : "png" };
}
