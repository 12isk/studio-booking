import { describe, expect, it } from "vitest";
import { DIGITS_ASPECT, digitPoints, inDigits, PHONE_WEIGHT } from "@/lib/wave/digits";

describe("the digits of the 404 page", () => {
  it("leaves the counters open", () => {
    expect(inDigits(0.5, 0.5)).toBe(false); // inside the 0
    expect(inDigits((0.8 * 0.45) / DIGITS_ASPECT, 0.52)).toBe(false); // the triangle of the 4
    expect(inDigits(0.02, 0.1)).toBe(false); // above the 4's diagonal
  });
  it("leaves air between the numbers", () => {
    for (const x of [0.86, DIGITS_ASPECT - 0.86]) for (let y = 0; y <= 1; y += 0.05) expect(inDigits(x / DIGITS_ASPECT, y)).toBe(false);
  });
  it("is bold: ink covers a good part of the box", () => {
    let ink = 0;
    for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) if (inDigits((i + 0.5) / 100, (j + 0.5) / 100)) ink++;
    expect(ink / 10_000).toBeGreaterThan(0.38);
  });
  it("is lighter on phones, inside the same outline", () => {
    let bold = 0, phone = 0;
    for (let i = 0; i < 200; i++) for (let j = 0; j < 200; j++) {
      const x = (i + 0.5) / 200, y = (j + 0.5) / 200;
      if (inDigits(x, y)) bold++;
      if (inDigits(x, y, PHONE_WEIGHT)) phone++;
    }
    expect(phone / bold).toBeGreaterThan(0.82);
    expect(phone / bold).toBeLessThan(0.93);
    expect(inDigits(0.001, 0.69, PHONE_WEIGHT)).toBe(true); // the crossbar still reaches the edge, where the lines start
    expect(inDigits(0.999, 0.69, PHONE_WEIGHT)).toBe(true);
  });
  it("puts every grain in a digit and keeps their order", () => {
    const places = new Float32Array(2000).map((_, i) => (i % 2 ? 0 : ((i / 2) * 0.618) % 1));
    const points = digitPoints(places);
    const grains = Array.from({ length: 1000 }, (_, i) => ({ from: places[i * 2], x: points[i * 2], y: points[i * 2 + 1] }));
    grains.sort((a, b) => a.from - b.from);
    grains.forEach((g, i) => { if (i) expect(g.x).toBeGreaterThanOrEqual(grains[i - 1].x); });
    // The points were tested before being stored with less precision: allow for it at the edges.
    expect(grains.filter((g) => inDigits(g.x, g.y)).length).toBeGreaterThan(990);
  });
});
