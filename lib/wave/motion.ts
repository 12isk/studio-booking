// The rules behind the landing wave's movement. Pure, so they can be tested; engine.ts draws the result.

/** zone: which section's shape (1 to 4). w: 0 = wave, 1 = shape. v: how fast w is changing. */
export type Shape = { zone: number; w: number; v: number };

const PULL = 13;
const DRAG = 7.2;
/** Distances (in screen heights) where a shape is wanted, and where it no longer is. */
const NEAR = 0.38;
const FAR = 0.46;

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Scrolling only picks the target; a spring moves w towards it at its own pace. The shape can change only
 * while the grains are back in the wave.
 * @param distances each section's centre from the screen's centre, in screen heights
 * @param still reduced motion: no spring, the right shape at once
 */
export function stepShape(s: Shape, distances: number[], dt: number, still = false): Shape {
  const closest = Math.min(...distances);
  const zone = distances.indexOf(closest) + 1;
  if (still) return { zone, w: closest < 0.5 ? 1 : 0, v: 0 };

  const step = Math.min(0.05, Math.max(0, dt));
  const target = zone === s.zone ? 1 - smoothstep(NEAR, FAR, closest) : 0;
  const v = s.v + ((target - s.w) * PULL - s.v * DRAG) * step;
  const w = Math.min(1, Math.max(0, s.w + v * step));
  return w < 0.015 && zone !== s.zone ? { zone, w, v: 0 } : { zone: s.zone, w, v };
}

/** On the 404 page nothing scrolls: the wave plays this long (in seconds), then its digits form. */
const INTRO = 1.1;
export const afterIntro = (distances: number[], age: number): number[] => (age < INTRO ? distances.map(() => 9) : distances);

/** Which burst a click replaces: the oldest, whose grains are the closest to home. */
export const nextBurst = (ages: number[]): number => ages.indexOf(Math.max(...ages));

/**
 * The parallax between the text and the wave: how far the wave sits from the middle of the screen (in screen
 * heights, down is positive). It travels up behind the text, slower, and starts again from below where a section
 * is centred. That is where it should be; followDrift takes it there without a visible jump.
 * @param stops the scroll positions that centre each picture, in page order
 * @param start its place on the first screen
 * @param reach how far it travels either side of the middle
 */
export function waveDrift(stops: number[], y: number, start: number, reach: number): number {
  const next = stops.findIndex((s) => y < s);
  if (next < 0) return reach;
  const from = next ? stops[next - 1] : 0;
  const top = next ? reach : start;
  return top - ((top + reach) * (y - from)) / (stops[next] - from);
}

/** The most the visible wave moves, as a share of the scroll. */
const SHARE = 0.7;

/**
 * Takes the wave towards its place. While its grains can be seen it only moves with the scroll (up when scrolling
 * down); it goes back to its start only while they are in a section's picture. Scroll past a section too fast for
 * its picture to form, and the wave simply waits where it is.
 * @param scrolled this frame's scroll, in screen heights
 * @param w how far the picture has formed (Shape.w)
 */
export function followDrift(drift: number, place: number, scrolled: number, w: number, dt: number): number {
  const gap = place - drift;
  const hidden = smoothstep(0.93, 1, w) * Math.min(1, dt * 9);
  const along = gap * scrolled < 0 ? Math.min(1, (Math.abs(scrolled) * SHARE) / Math.abs(gap)) : 0;
  return drift + gap * Math.max(hidden, along);
}

/** average: set on the last frame of each window, null otherwise. */
export type Pace = { sum: number; frames: number; started: boolean; average: number | null };
export const newPace = (): Pace => ({ sum: 0, frames: 0, started: false, average: null });
const WINDOW = 30;

/** Averages frame times 30 at a time. The first 30 are ignored: the page is still starting up. */
export function timeFrame(p: Pace, seconds: number): Pace {
  const sum = p.sum + seconds;
  const frames = p.frames + 1;
  return frames < WINDOW
    ? { sum, frames, started: p.started, average: null }
    : { sum: 0, frames: 0, started: true, average: p.started ? sum / frames : null };
}

export type Grains = { count: number; cuts: number; first: number };
const SETTLED = 9;

/**
 * Fewer grains on a slow device. If two cuts don't make frames faster, the screen or a battery saver is the
 * limit, so all the grains come back for good.
 * @param avg average frame time, in seconds
 */
export function tuneGrains(g: Grains, full: number, avg: number): Grains {
  if (g.cuts >= SETTLED || avg <= 0.023) return g;
  if (g.cuts === 2 && avg > g.first * 0.88) return { ...g, count: full, cuts: SETTLED };
  const count = Math.round(g.count * 0.8);
  return count < full * 0.35 ? g : { count, cuts: g.cuts + 1, first: g.cuts ? g.first : avg };
}
