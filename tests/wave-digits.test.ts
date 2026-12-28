import { describe, expect, it } from "vitest";
import { digitPoints, inDigits } from "@/lib/wave/digits";

describe("the digits of the 404 page", () => {
  it("leaves the counters open", () => {
    expect(inDigits(0.5, 0.5)).toBe(false); // inside the 0
    expect(inDigits(0.338 * 0.45, 0.52)).toBe(false); // the triangle of the 4
    expect(inDigits(0.02, 0.1)).toBe(false); // above the 4's diagonal
  });
  it("is heavy: ink covers more than half of the box", () => {
    let ink = 0;
    for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) if (inDigits((i + 0.5) / 100, (j + 0.5) / 100)) ink++;
    expect(ink / 10_000).toBeGreaterThan(0.5);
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
