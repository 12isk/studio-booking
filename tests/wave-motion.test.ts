import { describe, expect, it } from "vitest";
import { newPace, stepShape, timeFrame, tuneGrains, type Shape, waveDrift, followDrift, afterIntro, nextBurst } from "@/lib/wave/motion";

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

describe("the wave while scrolling through the whole page", () => {
  const H = 900, stops = [900, 1900, 2900, 3900], end = 4000, dt = 1 / 60;
  /** Scrolls at a steady speed (px/s) and returns what a visitor sees of the wave's own movement, in pixels. */
  const ride = (speed: number) => {
    let s: Shape = { zone: 1, w: 0, v: 0 };
    const down = speed > 0, path = Array.from({ length: Math.floor(end / (Math.abs(speed) * dt)) }, (_, i) => i * Math.abs(speed) * dt);
    const ys = down ? path : path.map((y) => end - y);
    let drift = waveDrift(stops, ys[0], 0.24, 0.22), against = 0, along = 0;
    ys.forEach((y, i) => {
      s = stepShape(s, stops.map((p) => Math.abs(p - y) / H), dt);
      const next = followDrift(drift, waveDrift(stops, y, 0.24, 0.22), i ? (y - ys[i - 1]) / H : 0, s.w, dt);
      const seen = (next - drift) * H * (1 - s.w) * (down ? 1 : -1);
      against = Math.max(against, seen);
      along = Math.min(along, seen);
      drift = next;
    });
    return { against, along: -along, drift };
  };
  it.each([300, 600, 1200, 2500, 5000, 9000])("never jumps against the scroll at %i px/s", (speed) => {
    for (const dir of [1, -1]) {
      expect(ride(speed * dir).against).toBeLessThan(2.5);
      expect(ride(speed * dir).along).toBeLessThan(speed * dt * 0.75);
    }
  });
  it("still travels with a normal scroll, and goes back to its place inside a picture", () => {
    expect(ride(600).along).toBeGreaterThan(2);
    let drift = -0.22;
    for (let i = 0; i < 90; i++) drift = followDrift(drift, 0.22, 0, 1, dt);
    expect(drift).toBeCloseTo(0.22, 2);
    expect(followDrift(-0.22, 0.22, 0, 0.5, dt)).toBe(-0.22);
  });
});

describe("the 404 page", () => {
  it("plays the wave first, then forms the digits", () => {
    let s = wave;
    for (let i = 0; i < 60; i++) s = stepShape(s, afterIntro([0], i / 60), 1 / 60);
    expect(s.w).toBe(0);
    for (let i = 60; i < 210; i++) s = stepShape(s, afterIntro([0], i / 60), 1 / 60);
    expect(s.w).toBeGreaterThan(0.95);
  });
  it("replaces the oldest burst, so grains still flying don't jump", () => {
    expect(nextBurst([0.4, 9, 2])).toBe(1);
    expect(nextBurst([0.1, 0.2, 0.9])).toBe(2);
  });
});
