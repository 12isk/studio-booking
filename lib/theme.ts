// WCAG relative luminance; picks black or white text so studio colours stay readable.
function channel(c: number) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Bad colour ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function readableOn(bg: string): "#000000" | "#ffffff" {
  return contrast(bg, "#000000") >= contrast(bg, "#ffffff") ? "#000000" : "#ffffff";
}

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, share: number) =>
  "#" + parts(a).map((c, i) => Math.round(c + (parts(b)[i] - c) * share).toString(16).padStart(2, "0")).join("");

// ground: the page the button sits on. away: where to push a colour that is too close to it. ink: the plain button.
// edge: how much a button must stand out. Low on purpose: its text is always readable, so a yellow stays yellow.
const MODES = {
  light: { ground: "#eaeae7", away: "#000000", ink: "#171717", edge: 1.5 },
  dark: { ground: "#161617", away: "#ffffff", ink: "#ededed", edge: 2 },
} as const;

function standOut(hex: string, ground: string, away: string, min: number): string {
  let share = 0, out = hex;
  while (contrast(out, ground) < min && share < 1) out = mix(hex, away, (share += 0.02));
  return out;
}

export const ANGLES = [90, 135, 180] as const;
/** A studio's colour. With a second one it is a gradient from the first to the second, `angle` in CSS degrees. */
export type Brand = { color: string; color2: string | null; angle: (typeof ANGLES)[number] };

/** From the studio's row. A direction the database would refuse falls back to the diagonal. */
export const brandOf = (row: { primary_color: string; brand_color_2?: string | null; brand_angle?: number }): Brand => ({
  color: row.primary_color, color2: row.brand_color_2 ?? null, angle: ANGLES.find((a) => a === row.brand_angle) ?? 135,
});

type Fg = "#000000" | "#ffffff";
const READABLE = 4.5;
const SAMPLES = Array.from({ length: 11 }, (_, i) => i / 10);
const away = (fg: Fg): Fg => (fg === "#ffffff" ? "#000000" : "#ffffff");

/** Both ends moved just enough for this text to be readable all along, and to stand out from the page. A gradient
 *  can be darker in its middle than at its ends, so points along it are checked; the ends come closer if needed. */
function fitGradient(a: string, b: string, fg: Fg, mode: keyof typeof MODES): [string, string] {
  const { ground, away: off, edge } = MODES[mode];
  const fit = (c: string) => standOut(standOut(c, ground, off, edge), fg, away(fg), READABLE);
  let ends: [string, string] = [fit(a), fit(b)];
  for (let i = 0; i < 60 && SAMPLES.some((t) => contrast(mix(ends[0], ends[1], t), fg) < READABLE); i++) {
    ends = [fit(mix(ends[0], ends[1], 0.04)), fit(mix(ends[1], ends[0], 0.04))];
  }
  return ends;
}

function gradient(a: string, b: string, mode: keyof typeof MODES): { ends: [string, string]; fg: Fg } {
  const moved = (ends: [string, string]) => [a, b].reduce((n, c, i) => n + parts(c).reduce((m, x, j) => m + Math.abs(x - parts(ends[i])[j]), 0), 0);
  const [white, black] = (["#ffffff", "#000000"] as const).map((fg) => ({ ends: fitGradient(a, b, fg, mode), fg }));
  return moved(white.ends) <= moved(black.ends) ? white : black;
}

type BrandVar = "--brand" | "--brand-fg" | "--brand-hover" | "--brand-line" | "--brand-image" | "--brand-image-hover";

/** The studio's colour, made safe for its buttons: --brand (fill), --brand-fg (text on it), --brand-hover, the two
 *  --brand-image (the gradient, or none) and --brand-line, one plain colour with more contrast, for thin marks.
 *  A colour that already works is kept as chosen. */
export function brandColors({ color, color2, angle }: Brand, mode: keyof typeof MODES): Record<BrandVar, string> {
  const { ground, away: off, ink, edge } = MODES[mode];
  const chosen = color.toLowerCase();
  if (color2) {
    const { ends, fg } = gradient(chosen, color2.toLowerCase(), mode);
    const dark = fg === "#ffffff" && ends.every((c) => luminance(c) < 0.03), pale = fg === "#000000" && ends.every((c) => luminance(c) > 0.75);
    const hover = ends.map((c) => mix(c, dark ? "#ffffff" : pale ? "#000000" : away(fg), 0.14));
    const image = (c: string[]) => `linear-gradient(${angle}deg,${c[0]},${c[1]})`;
    return {
      "--brand": ends[0], "--brand-fg": fg, "--brand-hover": hover[0], "--brand-line": standOut(ends[0], ground, off, 3),
      "--brand-image": image(ends), "--brand-image-hover": image(hover),
    };
  }
  const grey = Math.max(...parts(chosen)) - Math.min(...parts(chosen)) < 24;
  const brand = grey && contrast(chosen, ground) < edge ? ink : standOut(chosen, ground, off, edge);
  const fg = readableOn(brand);
  // Hover moves away from the text's colour, so it stays readable; near-black has no darker, so it goes lighter.
  const hover = fg === "#ffffff" ? mix(brand, luminance(brand) < 0.03 ? "#ffffff" : "#000000", 0.12)
    : luminance(brand) > 0.75 ? mix(brand, "#000000", 0.12) : mix(brand, "#ffffff", 0.2);
  return { "--brand": brand, "--brand-fg": fg, "--brand-hover": hover, "--brand-line": standOut(brand, ground, off, 3), "--brand-image": "none", "--brand-image-hover": "none" };
}

/** Whether guests see something else than what was chosen, on the public (light) page. */
export function isAdjusted(brand: Brand): boolean {
  const c = brandColors(brand, "light");
  return brand.color2
    ? c["--brand-image"] !== `linear-gradient(${brand.angle}deg,${brand.color.toLowerCase()},${brand.color2.toLowerCase()})`
    : c["--brand"] !== brand.color.toLowerCase();
}

/** A second colour to start a gradient from: the next hue over, or a lighter or darker grey. */
export function partner(hex: string): string {
  const [r, g, b] = parts(hex);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d < 24) return mix(hex, luminance(hex) > 0.3 ? "#000000" : "#ffffff", 0.3);
  const hue = (max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) - 0.7;
  const f = (n: number) => { const k = (((n + hue) % 6) + 6) % 6; return Math.round(max - d * Math.max(0, Math.min(k, 4 - k, 1))); };
  return "#" + [f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, "0")).join("");
}

/** CSS that gives one studio's dashboard its colour in both modes. `:has` ties it to the shell that shows this
 *  studio: Next keeps pages you left mounted but hidden, and theirs must not leak. Slug and colours are checked by the database. */
export function dashboardBrandCss(slug: string, brand: Brand): string {
  const rules = (mode: "light" | "dark") => Object.entries(brandColors(brand, mode)).map(([k, v]) => `${k}:${v}`).join(";");
  const shell = `.app:has([data-brand-of="${slug}"])`;
  return `${shell}{${rules("light")}}html[data-theme="dark"] ${shell}{${rules("dark")}}`;
}
