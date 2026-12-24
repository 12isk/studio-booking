import { describe, expect, it } from "vitest";
import { brandColors, contrast, isAdjusted, partner } from "@/lib/theme";
import { looksLike, mainColors } from "@/lib/logo-colors";

const solid = (color: string) => ({ color, color2: null, angle: 135 as const });
const stops = (image: string) => [...image.matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]);
const between = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
}).join("");

const GROUND = { light: "#eaeae7", dark: "#161617" } as const;
const steps = [0, 51, 102, 153, 204, 255];
const every = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join(""))));

describe.each(["light", "dark"] as const)("a studio's colour on its buttons, %s", (mode) => {
  it("is readable and stands out from the page, whatever colour the studio picks", () => {
    for (const colour of [...every, "#111111", "#c4bc00", "#fffbe6"]) {
      const c = brandColors(solid(colour), mode);
      expect(contrast(c["--brand"], c["--brand-fg"]), `text on ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["--brand-hover"], c["--brand-fg"]), `hover ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(c["--brand-hover"], `hover shows on ${colour}`).not.toBe(c["--brand"]);
      expect(contrast(c["--brand"], GROUND[mode]), `${colour} on the page`).toBeGreaterThanOrEqual(1.5);
      expect(contrast(c["--brand-line"], GROUND[mode]), `line in ${colour}`).toBeGreaterThanOrEqual(3);
    }
  });
});

it("keeps a colour that already works exactly as chosen", () => {
  expect(brandColors(solid("#c4bc00"), "light")).toMatchObject({ "--brand": "#c4bc00", "--brand-fg": "#000000" });
  expect(brandColors(solid("#c4bc00"), "dark")["--brand"]).toBe("#c4bc00");
  expect(brandColors(solid("#111111"), "light")).toMatchObject({ "--brand": "#111111", "--brand-fg": "#ffffff" });
});
it("a grey that would vanish becomes the app's own button", () => {
  expect(brandColors(solid("#111111"), "dark")).toMatchObject({ "--brand": "#ededed", "--brand-fg": "#000000" });
  expect(brandColors(solid("#ffffff"), "light")).toMatchObject({ "--brand": "#171717", "--brand-fg": "#ffffff" });
});

describe.each(["light", "dark"] as const)("a gradient on its buttons, %s", (mode) => {
  it("keeps the text readable along the whole gradient, whatever the two colours", () => {
    const some = every.filter((_, i) => i % 5 === 0);
    const bad: string[] = [];
    for (const color of some) for (const color2 of some) {
      const c = brandColors({ color, color2, angle: 135 }, mode);
      for (const image of [c["--brand-image"], c["--brand-image-hover"]]) {
        const [a, b] = stops(image);
        for (let t = 0; t <= 10; t++) if (contrast(between(a, b, t / 10), c["--brand-fg"]) < 4.45) { bad.push(`${color} ${color2} ${image}`); break; }
      }
      const [a, b] = stops(c["--brand-image"]);
      if (Math.min(contrast(a, GROUND[mode]), contrast(b, GROUND[mode])) < 1.4) bad.push(`${color} ${color2} fades into the page`);
      if (c["--brand-image-hover"] === c["--brand-image"]) bad.push(`${color} ${color2} hover`);
      if (contrast(c["--brand-line"], GROUND[mode]) < 3) bad.push(`${color} ${color2} line`);
    }
    expect(bad).toEqual([]);
  });
});
it("keeps a gradient that already works, with its direction", () => {
  expect(brandColors({ color: "#6b3fa0", color2: "#1e4fa8", angle: 90 }, "light")).toMatchObject({ "--brand-image": "linear-gradient(90deg,#6b3fa0,#1e4fa8)", "--brand": "#6b3fa0", "--brand-fg": "#ffffff" });
  expect(brandColors(solid("#6b3fa0"), "light")["--brand-image"]).toBe("none");
});
it("says when the colours had to be adjusted", () => {
  expect(isAdjusted({ color: "#000000", color2: "#ffffff", angle: 135 })).toBe(true);
  expect(isAdjusted({ color: "#6b3fa0", color2: "#1e4fa8", angle: 135 })).toBe(false);
  expect(isAdjusted(solid("#c4bc00"))).toBe(false);
});
it("offers a second colour to start a gradient from", () => {
  for (const c of every) expect(partner(c), c).toMatch(/^#[0-9a-f]{6}$/);
  for (const c of ["#c4bc00", "#171717", "#ffffff", "#1e4fa8"]) expect(partner(c)).not.toBe(c);
});

it("sees near-identical shades as the same suggestion", () => {
  expect(looksLike("#da481c", "#d9481c")).toBe(true);
  expect(looksLike("#d9481c", "#b3264a")).toBe(false);
});

describe("mainColors", () => {
  const image = (...areas: [number, number[]][]) => new Uint8ClampedArray(areas.flatMap(([n, px]) => Array.from({ length: n }, () => px).flat()));
  it("gives the logo's colours, most present first, without white, black, grey or see-through parts", () => {
    expect(mainColors(image([500, [255, 255, 255, 255]], [100, [20, 20, 20, 255]], [100, [30, 80, 170, 255]], [200, [217, 72, 28, 255]], [900, [0, 255, 0, 0]])))
      .toEqual(["#d9481c", "#1e50aa"]);
  });
  it("counts near-identical shades as one and skips specks", () => {
    expect(mainColors(image([200, [217, 72, 28, 255]], [150, [222, 80, 30, 255]], [2, [30, 80, 170, 255]]))).toHaveLength(1);
  });
  it("gives nothing for a black and white logo", () => {
    expect(mainColors(image([100, [0, 0, 0, 255]], [100, [255, 255, 255, 255]]))).toEqual([]);
  });
});
