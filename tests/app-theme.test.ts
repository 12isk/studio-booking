import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pickTheme, themeScript } from "@/lib/app-theme";
import { contrast } from "@/lib/theme";

const css = readFileSync("app/globals.css", "utf8");
const tokens = (selector: string) => {
  const from = css.indexOf(`${selector} {`);
  expect(from, selector).toBeGreaterThan(-1);
  const block = css.slice(from, css.indexOf("}", from));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
};

describe.each([["light", ":root, .light"], ["dark", "html[data-theme=\"dark\"] .app"]])("%s colours", (_, selector) => {
  const c = tokens(selector);
  it.each(["ink", "ink-2", "ink-3", "rec-ink"])("%s is readable on every ground", (text) => {
    for (const ground of ["surface", "raised", "frame"]) expect(contrast(c[text], c[ground]), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.3);
  });
  it("button text is readable, also on hover", () => {
    expect(contrast(c["on-ink"], c.ink)).toBeGreaterThanOrEqual(7);
    expect(contrast(c["on-ink"], c["ink-hover"])).toBeGreaterThanOrEqual(7);
  });
});

it("no page of the app fixes a colour that dark mode can't change", () => {
  const files = ["app/d", "app/onboarding", "app/connexion", "app/inscription", "app/invitation", "app/admin"].flatMap((d) =>
    readdirSync(d, { recursive: true }).map((f) => join(d, String(f))).filter((f) => f.endsWith(".tsx")));
  files.push(...["app-shell", "auth-card", "copy-link", "form-bits", "nav-link", "shell-frame", "timeline", "wizard-shell"].map((f) => `components/${f}.tsx`));
  const bad = files.flatMap((f) => readFileSync(f, "utf8").split("\n").flatMap((line, i) => {
    const fixed = /bg-white|\b(bg|text|border)-\[(#|rgb)|gradient\(.*#/.test(line) || (/bg-ink\b/.test(line) && /text-white/.test(line));
    // The two places that show a studio's own page, which has no dark mode.
    return fixed && !/apercu|branding-form/.test(f) ? [`${f}:${i + 1}`] : [];
  }));
  expect(bad).toEqual([]);
});

describe("pickTheme", () => {
  it.each([["dark", false, "dark"], ["light", true, "light"], [null, true, "dark"], [null, false, "light"], ["junk", true, "dark"]] as const)(
    "saved %s, device dark %s: %s", (saved, device, want) => expect(pickTheme(saved, device)).toBe(want));
});

describe("themeScript (before the first paint)", () => {
  const run = (storage: () => string | null, device: boolean) => {
    const root = { dataset: {} as Record<string, string> };
    new Function("localStorage", "matchMedia", "document", themeScript)(
      { getItem: storage }, () => ({ matches: device }), { documentElement: root });
    return root.dataset.theme;
  };
  it("agrees with pickTheme", () => {
    for (const saved of ["dark", "light", null, "junk"]) for (const device of [true, false]) expect(run(() => saved, device)).toBe(pickTheme(saved, device));
  });
  it("follows the device when storage is blocked", () => expect(run(() => { throw new Error("blocked"); }, true)).toBe("dark"));
});
