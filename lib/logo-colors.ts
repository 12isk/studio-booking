const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Close enough to look like the same colour in a small dot. */
export const looksLike = (a: string, b: string) => Math.hypot(...rgbOf(a).map((c, i) => c - rgbOf(b)[i])) < 30;

/** The colours that stand out in an image (RGBA bytes), most present first. White, black, greys and see-through
 *  parts are left out: they are already among the suggestions, or are only the logo's background. */
export function mainColors(px: Uint8ClampedArray, max = 3): string[] {
  const groups = new Map<number, { n: number; sum: [number, number, number] }>();
  let seen = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    seen++;
    const rgb = [px[i], px[i + 1], px[i + 2]];
    if (Math.max(...rgb) - Math.min(...rgb) < 40) continue;
    const key = rgb.reduce((k, c) => k * 8 + (c >> 5), 0);
    const g = groups.get(key) ?? { n: 0, sum: [0, 0, 0] };
    g.n++;
    rgb.forEach((c, j) => { g.sum[j] += c; });
    groups.set(key, g);
  }
  const found: { n: number; rgb: number[] }[] = [];
  for (const g of [...groups.values()].sort((a, b) => b.n - a.n)) {
    const rgb = g.sum.map((c) => Math.round(c / g.n));
    const same = found.find((f) => Math.hypot(...f.rgb.map((c, i) => c - rgb[i])) < 70);
    if (same) same.n += g.n;
    else found.push({ n: g.n, rgb });
  }
  return found.filter((f) => f.n >= seen * 0.03).sort((a, b) => b.n - a.n).slice(0, max)
    .map((f) => "#" + f.rgb.map((c) => c.toString(16).padStart(2, "0")).join(""));
}

/** Browser only. A logo that can't be read simply gives no suggestion. */
export async function logoColors(url: string): Promise<string[]> {
  const image = await createImageBitmap(await (await fetch(url)).blob());
  const k = Math.min(1, 64 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * k));
  canvas.height = Math.max(1, Math.round(image.height * k));
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return mainColors(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
}
