import { describe, expect, it } from "vitest";
import { newPace, stepShape, timeFrame, tuneGrains, type Shape, waveDrift } from "@/lib/wave/motion";

const run = (s: Shape, d: number[], seconds: number, fps = 60) => {
  for (let i = 0; i < Math.round(seconds * fps); i++) s = stepShape(s, d, 1 / fps);
  return s;
};
const wave: Shape = { zone: 1, w: 0, v: 0 };

describe("stepShape", () => {
  it("forms in about a second, not at once", () => {
    expect(run(wave, [0, 2, 3, 4], 0.3).w).toBeLessThan(0.4);
    expect(run(wave, [0, 2, 3, 4], 1.5).w).toBeGreaterThan(0.95);
  });
  it("takes the same time at 30 and 120 frames a second", () =>
    expect(Math.abs(run(wave, [0, 2, 3, 4], 0.6, 30).w - run(wave, [0, 2, 3, 4], 0.6, 120).w)).toBeLessThan(0.06));
  it("stays a wave between sections", () => expect(run(wave, [0.6, 0.6, 2, 3], 2).w).toBe(0));
  it("goes back to the wave before another shape", () => {
    let s: Shape = { zone: 1, w: 1, v: 0 };
    for (let i = 0; i < 300; i++) {
      const n = stepShape(s, [3, 2, 1, 0], 1 / 60);
      if (n.zone !== s.zone) expect(n.w).toBeLessThan(0.02);
      s = n;
    }
    expect(s.zone).toBe(4);
    expect(s.w).toBeGreaterThan(0.95);
  });
  it("jumps straight there when motion is off", () => expect(stepShape(wave, [2, 0, 2, 3], 0, true)).toEqual({ zone: 2, w: 1, v: 0 }));
  it("survives a long pause", () => {
    const s = stepShape(wave, [0, 2, 3, 4], 30);
    expect(s.w).toBeGreaterThanOrEqual(0);
    expect(s.w).toBeLessThanOrEqual(1);
  });
});

describe("tuneGrains", () => {
  it("thins grains while that helps", () => {
    const a = tuneGrains({ count: 1000, cuts: 0, first: 0 }, 1000, 0.03);
    expect(a).toEqual({ count: 800, cuts: 1, first: 0.03 });
    expect(tuneGrains(a, 1000, 0.016)).toEqual(a);
  });
  it("gives them back when the screen is the limit, and stops", () => {
    const back = tuneGrains({ count: 640, cuts: 2, first: 0.033 }, 1000, 0.033);
    expect(back.count).toBe(1000);
    expect(tuneGrains(back, 1000, 0.05)).toEqual(back);
  });
  // A device whose frames take as long as the grains they draw, measured the way the engine does it.
  const settle = (fullFrame: number) => {
    let g = { count: 34_000, cuts: 0, first: 0 };
    let pace = newPace();
    for (let i = 0; i < 600; i++) {
      pace = timeFrame(pace, Math.max(1 / 60, (fullFrame * g.count) / 34_000));
      if (pace.average !== null) g = tuneGrains(g, 34_000, pace.average);
    }
    return g.count;
  };
  it.each([0.028, 0.04, 0.05, 0.07, 0.1])("keeps fewer grains on a phone that needs %s s a frame", (s) => expect(settle(s)).toBeLessThan(28_000));
  it("leaves a fast device alone, even after a slow start", () => {
    expect(settle(0.016)).toBe(34_000);
    let pace = newPace();
    for (let i = 0; i < 30; i++) pace = timeFrame(pace, 0.1);
    expect(pace.average).toBeNull();
  });
  it("never goes below 35 % of the grains", () => {
    let g = { count: 1000, cuts: 0, first: 0 };
    for (const avg of [0.1, 0.05, 0.045, 0.04, 0.035, 0.03, 0.03, 0.03]) g = tuneGrains(g, 1000, avg);
    expect(g.count).toBeGreaterThanOrEqual(350);
  });
});

describe("waveDrift", () => {
  const stops = [800, 1600, 2600];
  const at = (y: number) => waveDrift(stops, y, 0.24, 0.22);
  it("starts low on the first screen", () => expect(at(0)).toBe(0.24));
  it("moves up with the text, but at less than half its speed", () => {
    for (const [a, b] of [[0, 799], [801, 1599], [1601, 2599]]) {
      const speed = ((at(a) - at(b)) * 800) / (b - a); // on an 800px screen
      expect(speed).toBeGreaterThan(0.25);
      expect(speed).toBeLessThan(0.5);
    }
  });
  it("goes back down only where a section is centred and its picture hides the wave", () => {
    for (const s of stops) {
      expect(at(s - 0.001)).toBeCloseTo(-0.22, 3);
      expect(at(s)).toBeCloseTo(0.22, 3);
    }
  });
  it("stays put after the last picture and when nothing is measured yet", () => {
    expect(at(9000)).toBe(0.22);
    expect(waveDrift([0, 0], 0, 0.24, 0.22)).toBe(0.22);
  });
});
