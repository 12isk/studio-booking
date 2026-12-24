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

/** The studio's one colour, made safe for its buttons: --brand (fill), --brand-fg (text on it), --brand-hover, and
 *  --brand-line for thin marks, which need more contrast. A colour that already works is kept as chosen. */
export function brandColors(hex: string, mode: keyof typeof MODES): Record<"--brand" | "--brand-fg" | "--brand-hover" | "--brand-line", string> {
  const { ground, away, ink, edge } = MODES[mode];
  const chosen = hex.toLowerCase();
  const grey = Math.max(...parts(chosen)) - Math.min(...parts(chosen)) < 24;
  const brand = grey && contrast(chosen, ground) < edge ? ink : standOut(chosen, ground, away, edge);
  const fg = readableOn(brand);
  // Hover moves away from the text's colour, so it stays readable; near-black has no darker, so it goes lighter.
  const hover = fg === "#ffffff" ? mix(brand, luminance(brand) < 0.03 ? "#ffffff" : "#000000", 0.12)
    : luminance(brand) > 0.75 ? mix(brand, "#000000", 0.12) : mix(brand, "#ffffff", 0.2);
  return { "--brand": brand, "--brand-fg": fg, "--brand-hover": hover, "--brand-line": standOut(brand, ground, away, 3) };
}

/** CSS that gives one studio's dashboard its colour in both modes. `:has` ties it to the shell that shows this
 *  studio: Next keeps pages you left mounted but hidden, and theirs must not leak. Slug and colour are checked by the database. */
export function dashboardBrandCss(slug: string, hex: string): string {
  const rules = (mode: "light" | "dark") => Object.entries(brandColors(hex, mode)).map(([k, v]) => `${k}:${v}`).join(";");
  const shell = `.app:has([data-brand-of="${slug}"])`;
  return `${shell}{${rules("light")}}html[data-theme="dark"] ${shell}{${rules("dark")}}`;
}
