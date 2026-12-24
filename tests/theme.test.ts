import { describe, expect, it } from "vitest";
import { brandColors, contrast } from "@/lib/theme";

const GROUND = { light: "#eaeae7", dark: "#161617" } as const;
const steps = [0, 51, 102, 153, 204, 255];
const every = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join(""))));

describe.each(["light", "dark"] as const)("a studio's colour on its buttons, %s", (mode) => {
  it("is readable and stands out from the page, whatever colour the studio picks", () => {
    for (const colour of [...every, "#111111", "#c4bc00", "#fffbe6"]) {
      const c = brandColors(colour, mode);
      expect(contrast(c["--brand"], c["--brand-fg"]), `text on ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["--brand-hover"], c["--brand-fg"]), `hover ${colour}`).toBeGreaterThanOrEqual(4.5);
      expect(c["--brand-hover"], `hover shows on ${colour}`).not.toBe(c["--brand"]);
      expect(contrast(c["--brand"], GROUND[mode]), `${colour} on the page`).toBeGreaterThanOrEqual(1.5);
      expect(contrast(c["--brand-line"], GROUND[mode]), `line in ${colour}`).toBeGreaterThanOrEqual(3);
    }
  });
});

it("keeps a colour that already works exactly as chosen", () => {
  expect(brandColors("#c4bc00", "light")).toMatchObject({ "--brand": "#c4bc00", "--brand-fg": "#000000" });
  expect(brandColors("#c4bc00", "dark")["--brand"]).toBe("#c4bc00");
  expect(brandColors("#111111", "light")).toMatchObject({ "--brand": "#111111", "--brand-fg": "#ffffff" });
});
it("a grey that would vanish becomes the app's own button", () => {
  expect(brandColors("#111111", "dark")).toMatchObject({ "--brand": "#ededed", "--brand-fg": "#000000" });
  expect(brandColors("#ffffff", "light")).toMatchObject({ "--brand": "#171717", "--brand-fg": "#ffffff" });
});
